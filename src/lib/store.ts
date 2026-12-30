import { create } from "zustand";
import { dbDelete, dbGetAll, dbPut, kvGet, kvSet } from "./db";
import { cancelFocusEnd, cancelReminder, rescheduleAll, scheduleFocusEnd, scheduleReminder } from "./notify";
import {
  defaultSettings,
  type Board,
  type Category,
  type FocusSession,
  type Note,
  type Notebook,
  type Reminder,
  type Settings,
} from "./types";
import { todayKey, uid } from "./utils";

export const INBOX_ID = "inbox";

interface AppState {
  ready: boolean;
  boards: Board[];
  categories: Category[];
  notebooks: Notebook[];
  notes: Note[];
  reminders: Reminder[];
  settings: Settings;
  focus: FocusSession | null;
  focusLog: Record<string, number>;

  init: () => Promise<void>;

  addBoard: (p: Partial<Board>) => Board;
  saveBoard: (id: string, patch: Partial<Board>) => void;
  removeBoard: (id: string) => void;
  duplicateBoard: (id: string) => void;

  addCategory: (name: string, emoji: string) => void;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  removeCategory: (id: string) => void;

  addNotebook: (name: string, emoji: string, color: string) => Notebook;
  updateNotebook: (id: string, patch: Partial<Notebook>) => void;
  removeNotebook: (id: string) => void;

  addNote: (p?: Partial<Note>) => Note;
  updateNote: (id: string, patch: Partial<Note>) => void;
  removeNote: (id: string) => void;

  addReminder: (p: Partial<Reminder>) => Reminder;
  updateReminder: (id: string, patch: Partial<Reminder>) => void;
  removeReminder: (id: string) => void;

  setSettings: (patch: Partial<Settings>) => void;

  startFocus: (s: FocusSession) => void;
  finishFocus: (completed: boolean) => void;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  boards: [],
  categories: [],
  notebooks: [],
  notes: [],
  reminders: [],
  settings: defaultSettings,
  focus: null,
  focusLog: {},

  init: async () => {
    const [boards, categories, notebooks, notes, reminders, saved, focus, focusLog] = await Promise.all([
      dbGetAll<Board>("boards"),
      dbGetAll<Category>("categories"),
      dbGetAll<Notebook>("notebooks"),
      dbGetAll<Note>("notes"),
      dbGetAll<Reminder>("reminders"),
      kvGet<Settings>("settings"),
      kvGet<FocusSession | null>("focus"),
      kvGet<Record<string, number>>("focusLog"),
    ]);
    let nbs = notebooks;
    if (!nbs.find((n) => n.id === INBOX_ID)) {
      const inbox: Notebook = { id: INBOX_ID, name: "یادداشت سریع", emoji: "⚡", color: "#f59e0b", createdAt: 0 };
      nbs = [inbox, ...nbs];
      void dbPut("notebooks", inbox);
    }
    const settings = { ...defaultSettings, ...(saved ?? {}) };
    set({
      boards: boards.sort((a, b) => b.updatedAt - a.updatedAt),
      categories: categories.sort((a, b) => a.order - b.order),
      notebooks: nbs.sort((a, b) => a.createdAt - b.createdAt),
      notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
      reminders,
      settings,
      focus: focus ?? null,
      focusLog: focusLog ?? {},
      ready: true,
    });
    void rescheduleAll(reminders);
  },

  // ---------- boards
  addBoard: (p) => {
    const b: Board = {
      id: uid(),
      name: "رود‌مپ جدید",
      emoji: "🗺️",
      color: "#7c5cff",
      categoryId: null,
      nodes: [],
      edges: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...p,
    };
    set({ boards: [b, ...get().boards] });
    void dbPut("boards", b);
    return b;
  },
  saveBoard: (id, patch) => {
    let updated: Board | undefined;
    const boards = get().boards.map((b) => {
      if (b.id !== id) return b;
      updated = { ...b, ...patch, updatedAt: Date.now() };
      return updated;
    });
    if (!updated) return;
    set({ boards });
    void dbPut("boards", updated);
  },
  removeBoard: (id) => {
    const linked = get().notes.filter((n) => n.boardId === id);
    set({
      boards: get().boards.filter((b) => b.id !== id),
      notes: get().notes.map((n) => (n.boardId === id ? { ...n, boardId: null, nodeId: null } : n)),
    });
    void dbDelete("boards", id);
    get()
      .reminders.filter((r) => r.boardId === id)
      .forEach((r) => get().removeReminder(r.id));
    linked.forEach((n) => void dbPut("notes", { ...n, boardId: null, nodeId: null }));
  },
  duplicateBoard: (id) => {
    const source = get().boards;
    const root = source.find(b => b.id === id);
    if (!root) return;
    const copyTree = (board: Board, parentBoardId: string | null, parentNodeId: string | null, seen: Set<string>) => {
      if (seen.has(board.id)) return;
      const path = new Set(seen); path.add(board.id);
      const copy = JSON.parse(JSON.stringify(board)) as Board;
      const newId = uid();
      get().addBoard({ ...copy, id: newId, parentBoardId, parentNodeId,
        name: parentBoardId ? board.name : `${board.name} (کپی)`, createdAt: Date.now(), updatedAt: Date.now() });
      source.filter(b => b.parentBoardId === board.id && b.parentNodeId && board.nodes.some(n => n.id === b.parentNodeId))
        .forEach(b => copyTree(b, newId, b.parentNodeId ?? null, path));
    };
    copyTree(root, null, null, new Set());
  },

  // ---------- categories
  addCategory: (name, emoji) => {
    const c: Category = { id: uid(), name, emoji, order: get().categories.length };
    set({ categories: [...get().categories, c] });
    void dbPut("categories", c);
  },
  updateCategory: (id, patch) => {
    const categories = get().categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
    set({ categories });
    const c = categories.find((x) => x.id === id);
    if (c) void dbPut("categories", c);
  },
  removeCategory: (id) => {
    const affected = get().boards.filter((b) => b.categoryId === id);
    set({
      categories: get().categories.filter((c) => c.id !== id),
      boards: get().boards.map((b) => (b.categoryId === id ? { ...b, categoryId: null } : b)),
    });
    void dbDelete("categories", id);
    affected.forEach((b) => void dbPut("boards", { ...b, categoryId: null }));
  },

  // ---------- notebooks
  addNotebook: (name, emoji, color) => {
    const n: Notebook = { id: uid(), name, emoji, color, createdAt: Date.now() };
    set({ notebooks: [...get().notebooks, n] });
    void dbPut("notebooks", n);
    return n;
  },
  updateNotebook: (id, patch) => {
    const notebooks = get().notebooks.map((n) => (n.id === id ? { ...n, ...patch } : n));
    set({ notebooks });
    const n = notebooks.find((x) => x.id === id);
    if (n) void dbPut("notebooks", n);
  },
  removeNotebook: (id) => {
    if (id === INBOX_ID) return;
    const affected = get().notes.filter((n) => n.notebookId === id);
    const notes = get().notes.map((n) => (n.notebookId === id ? { ...n, notebookId: null } : n));
    set({ notebooks: get().notebooks.filter((n) => n.id !== id), notes });
    void dbDelete("notebooks", id);
    affected.forEach((n) => void dbPut("notes", { ...n, notebookId: null }));
  },

  // ---------- notes
  addNote: (p = {}) => {
    const n: Note = {
      id: uid(),
      title: "",
      html: "",
      notebookId: null,
      boardId: null,
      nodeId: null,
      pinned: false,
      color: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...p,
    };
    set({ notes: [n, ...get().notes] });
    void dbPut("notes", n);
    return n;
  },
  updateNote: (id, patch) => {
    let updated: Note | undefined;
    const notes = get().notes.map((n) => {
      if (n.id !== id) return n;
      updated = { ...n, ...patch, updatedAt: patch.updatedAt ?? Date.now() };
      return updated;
    });
    if (!updated) return;
    set({ notes });
    void dbPut("notes", updated);
  },
  removeNote: (id) => {
    set({ notes: get().notes.filter((n) => n.id !== id) });
    void dbDelete("notes", id);
  },

  // ---------- reminders
  addReminder: (p) => {
    const counter = get().settings.counter + 1;
    get().setSettings({ counter });
    const r: Reminder = {
      id: uid(),
      numId: counter,
      title: "",
      body: "",
      time: "20:00",
      date: todayKey(),
      repeat: "daily",
      days: [],
      enabled: true,
      boardId: null,
      nodeId: null,
      noteId: null,
      createdAt: Date.now(),
      ...p,
    };
    set({ reminders: [...get().reminders, r] });
    void dbPut("reminders", r);
    void scheduleReminder(r);
    return r;
  },
  updateReminder: (id, patch) => {
    let updated: Reminder | undefined;
    const reminders = get().reminders.map((r) => {
      if (r.id !== id) return r;
      updated = { ...r, ...patch };
      return updated;
    });
    if (!updated) return;
    set({ reminders });
    void dbPut("reminders", updated);
    void scheduleReminder(updated);
  },
  removeReminder: (id) => {
    const r = get().reminders.find((x) => x.id === id);
    set({ reminders: get().reminders.filter((x) => x.id !== id) });
    void dbDelete("reminders", id);
    if (r) void cancelReminder(r);
  },

  setSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    void kvSet("settings", settings);
  },

  // ---------- focus timer
  startFocus: (s) => {
    set({ focus: s });
    void kvSet("focus", s);
    void scheduleFocusEnd(
      new Date(s.endsAt),
      "⏱️ زمان تمرکز تمام شد",
      `${s.label || "جلسه تمرکز"} با موفقیت انجام شد. یک استراحت کوتاه بکن!`
    );
  },
  finishFocus: (completed) => {
    const f = get().focus;
    if (f && completed) {
      const key = todayKey();
      const focusLog = { ...get().focusLog, [key]: (get().focusLog[key] ?? 0) + f.minutes };
      set({ focusLog });
      void kvSet("focusLog", focusLog);
    }
    set({ focus: null });
    void kvSet("focus", null);
    void cancelFocusEnd();
  },
}));
