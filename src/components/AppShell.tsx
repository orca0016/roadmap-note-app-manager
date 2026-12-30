"use client";
import { useEffect, useRef } from "react";
import { useVisualViewport } from "@/lib/viewport";
import { importBubbleEdits, syncBubbleSnapshot } from "@/lib/bubbleSync";
import BoardEditor from "@/components/board/BoardEditor";
import { BottomNav } from "@/components/BottomNav";
import { ConfirmHost, Toaster, toast } from "@/components/ui/kit";
import { BoardsView } from "@/components/views/BoardsView";
import { HomeView } from "@/components/views/HomeView";
import { NoteEditor } from "@/components/views/NoteEditor";
import { NotesView } from "@/components/views/NotesView";
import { PlannerView } from "@/components/views/PlannerView";
import { SettingsView } from "@/components/views/SettingsView";
import { runBack } from "@/lib/back";
import { FloatingBubble, isAndroid, isNativeApp, onAppResume, setSystemBars } from "@/lib/native";
import { isTabRoute, useNav, type Tab } from "@/lib/nav";
import { isNative, onNotificationTap } from "@/lib/notify";
import { INBOX_ID, useApp } from "@/lib/store";
import { ACCENTS } from "@/lib/types";
import { faNum, todayKey, vibrate } from "@/lib/utils";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function importQuickNotes() {
  if (!isAndroid()) return;
  try {
    await importBubbleEdits();
    const { notes } = await FloatingBubble.drainPending();
    if (!notes.length) return;
    for (const n of notes) {
      const first = n.text.split("\n")[0].slice(0, 60);
      useApp.getState().addNote({
        title: first,
        html: n.text.split("\n").map((l) => `<p>${esc(l)}</p>`).join(""),
        notebookId: INBOX_ID,
        createdAt: n.ts,
        updatedAt: n.ts,
      });
    }
    toast(`${faNum(notes.length)} یادداشت سریع اضافه شد ⚡`);
  } catch {
    /* ignore */
  }
}

async function syncBubble() {
  if (!isAndroid() || !useApp.getState().settings.bubbleEnabled) return;
  try {
    const { granted } = await FloatingBubble.hasPermission();
    if (!granted) return;
    const { running, dismissed } = await FloatingBubble.isRunning();
    if (dismissed) { useApp.getState().setSettings({ bubbleEnabled: false }); return; }
    if (!running) await FloatingBubble.start();
  } catch {
    /* ignore */
  }
}

export default function AppShell() {
  useVisualViewport();
  const ready = useApp((s) => s.ready);
  const settings = useApp((s) => s.settings);
  const notes = useApp((s) => s.notes);
  const notebooks = useApp((s) => s.notebooks);
  const stack = useNav((s) => s.stack);

  useEffect(() => {
    if (!ready || !isAndroid() || !settings.bubbleEnabled) return;
    const timer = setTimeout(() => { void syncBubbleSnapshot().catch(() => {}); }, 800);
    return () => clearTimeout(timer);
  }, [ready, notes, notebooks, settings.bubbleEnabled]);

  useEffect(() => {
    if (ready && isAndroid()) void FloatingBubble.setDockMode({ mode: settings.bubbleDock }).catch(() => {});
  }, [ready, settings.bubbleDock]);

  // boot
  useEffect(() => {
    void useApp.getState().init();
  }, []);

  // theme
  useEffect(() => {
    if (!ready) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = settings.theme === "dark" || (settings.theme === "system" && mq.matches);
      const el = document.documentElement;
      const a = ACCENTS[settings.accent] ?? ACCENTS.violet;
      el.dataset.theme = dark ? "dark" : "light";
      el.dataset.amoled = String(dark && settings.amoled);
      el.style.setProperty("--accent", a.a);
      el.style.setProperty("--accent2", a.b);
      el.style.setProperty("--fs", String(settings.fontScale));
      void setSystemBars(dark ? (settings.amoled ? "#000000" : "#0f1020") : "#f3f4fb", !dark);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [ready, settings.theme, settings.accent, settings.amoled, settings.fontScale]);

  // android back button
  useEffect(() => {
    if (!isNativeApp()) return;
    let remove: (() => void) | undefined;
    void import("@capacitor/app").then(async ({ App }) => {
      const h = await App.addListener("backButton", () => {
        if (runBack()) return;
        const nav = useNav.getState();
        if (nav.pop()) return;
        if (nav.stack[0].name !== "home") return nav.setTab("home");
        void App.exitApp();
      });
      remove = () => void h.remove();
    });
    return () => remove?.();
  }, []);

  // notification taps, quick notes, bubble
  useEffect(() => {
    if (!ready) return;
    let off1: (() => void) | undefined;
    let off2: (() => void) | undefined;
    let off3: (() => void) | undefined;
    void onNotificationTap((x) => {
      if (x.boardId) {
        useNav.setState({ stack: [{ name: "boards" }, { name: "board", id: x.boardId, focusNode: x.nodeId ?? undefined }] });
      } else if (x.noteId) {
        useNav.setState({ stack: [{ name: "notes" }, { name: "note", id: x.noteId }] });
      }
    }).then((o) => (off1 = o));
    void importQuickNotes();
    void syncBubble();
    void onAppResume(() => {
      void importQuickNotes();
      void syncBubble();
    }).then((o) => (off2 = o));
    if (isAndroid()) {
      void FloatingBubble.addListener("quickNote", () => { void importQuickNotes(); void syncBubble(); }).then((h) => (off3 = () => void h.remove()));
    }
    return () => {
      off1?.();
      off2?.();
      off3?.();
    };
  }, [ready]);

  // focus timer completion (works while the app is open; a native notification covers the closed case)
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => {
      const f = useApp.getState().focus;
      if (f && Date.now() >= f.endsAt) {
        useApp.getState().finishFocus(true);
        toast("🎉 جلسه تمرکز تمام شد!");
        vibrate(200);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [ready]);

  // in-app reminder fallback for the browser preview (native uses the OS scheduler)
  const fired = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || isNative()) return;
    const t = setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      for (const r of useApp.getState().reminders) {
        if (!r.enabled || r.time !== hhmm) continue;
        const due = r.repeat === "daily" || (r.repeat === "weekly" && r.days.includes(now.getDay())) || (r.repeat === "once" && r.date === todayKey(now));
        const key = `${r.id}-${todayKey(now)}-${hhmm}`;
        if (!due || fired.current.has(key)) continue;
        fired.current.add(key);
        toast(`⏰ ${r.title}`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(r.title, { body: r.body });
      }
    }, 15000);
    return () => clearInterval(t);
  }, [ready]);

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <div className="bg-grad flex h-20 w-20 animate-pulse items-center justify-center rounded-3xl text-4xl shadow-2xl">🗺️</div>
      </div>
    );
  }

  const top = stack[stack.length - 1];
  const baseRoute = [...stack].reverse().find(isTabRoute);
  const base: Tab = (baseRoute?.name as Tab) ?? "home";

  const views: Record<Tab, React.ReactNode> = {
    home: <HomeView />,
    boards: <BoardsView />,
    notes: <NotesView />,
    planner: <PlannerView />,
    settings: <SettingsView />,
  };

  return (
    <div className="mx-auto flex h-dvh w-full max-w-3xl flex-col">
      <main className="min-h-0 flex-1">{views[base]}</main>
      <BottomNav active={base} />

      {top.name === "board" && (
        <BoardEditor key={top.id} boardId={top.id} focusNode={top.focusNode} onBack={() => useNav.getState().pop()} />
      )}
      {top.name === "note" && <NoteEditor key={top.id} noteId={top.id} onBack={() => useNav.getState().pop()} />}

      <Toaster />
      <ConfirmHost />
    </div>
  );
}
