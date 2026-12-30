import { dbPut } from "./db";
import { FloatingBubble, isAndroid } from "./native";
import { INBOX_ID, useApp } from "./store";
import type { Note } from "./types";

let importing: Promise<void> | null = null;
let syncing: Promise<void> = Promise.resolve();
let sent = new Map<string, number>();

export function importBubbleEdits(): Promise<void> {
  if (!isAndroid()) return Promise.resolve();
  if (importing) return importing;
  importing = (async () => {
    const { entries } = await FloatingBubble.pendingEdits();
    for (const op of entries) {
      const state = useApp.getState();
      const current = state.notes.find(n => n.id === op.id);
      if (current && current.updatedAt === op.ts && current.html === op.html && current.title === op.title) {
        await FloatingBubble.ackEdits({ ids: [op.opId] });
        continue;
      }
      const conflict = current ? current.updatedAt !== op.baseUpdatedAt : op.baseUpdatedAt > 0;
      const id = conflict ? "recovered-" + op.opId : op.id;
      const previous = state.notes.find(n => n.id === id);
      if (previous && previous.updatedAt === op.ts && previous.html === op.html) {
        await FloatingBubble.ackEdits({ ids: [op.opId] });
        continue;
      }
      const notebookId = state.notebooks.some(b => b.id === op.notebookId) ? op.notebookId : INBOX_ID;
      const note: Note = {
        boardId: null, nodeId: null, pinned: false, color: null, createdAt: op.ts,
        ...(conflict ? {} : current), id, title: op.title, html: op.html, notebookId, updatedAt: op.ts
      };
      await dbPut("notes", note);
      useApp.setState(s => ({ notes: [note, ...s.notes.filter(n => n.id !== id)] }));
      await FloatingBubble.ackEdits({ ids: [op.opId] });
    }
    if (entries.length) sent.clear();
  })().finally(() => { importing = null; });
  return importing;
}

export function syncBubbleSnapshot(): Promise<void> {
  if (!isAndroid()) return Promise.resolve();
  syncing = syncing.catch(() => {}).then(async () => {
    const { notes, notebooks, ready } = useApp.getState();
    if (!ready) return;
    const changed = notes.filter(n => sent.get(n.id) !== n.updatedAt);
    await FloatingBubble.syncSnapshot({ notes: changed, ids: notes.map(n => n.id), books: notebooks });
    sent = new Map(notes.map(n => [n.id, n.updatedAt]));
  });
  return syncing;
}
