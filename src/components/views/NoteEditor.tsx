"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RichEditor } from "@/components/editor/RichEditor";
import { ReminderSheet } from "@/components/ReminderSheet";
import { Icon } from "@/components/ui/Icon";
import { ColorDots, Sheet, confirmDialog, toast } from "@/components/ui/kit";
import { useApp } from "@/lib/store";
import { PALETTE } from "@/lib/types";
import { cn, relTime } from "@/lib/utils";

export function NoteEditor({ noteId, onBack }: { noteId: string; onBack: () => void }) {
  const note = useApp((s) => s.notes.find((n) => n.id === noteId));
  const { notebooks, boards, updateNote, removeNote, settings } = useApp();
  const [title, setTitle] = useState(note?.title ?? "");
  const [sheet, setSheet] = useState<null | "book" | "link" | "more">(null);
  const [remOpen, setRemOpen] = useState(false);
  const [pickBoard, setPickBoard] = useState<string | null>(null);
  const initial = useRef(note?.html ?? "");
  const pending = useRef<{ html?: string; title?: string }>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saved, setSaved] = useState(true);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = {};
    if (p.html !== undefined || p.title !== undefined) {
      useApp.getState().updateNote(noteId, p);
      setSaved(true);
    }
  }, [noteId]);

  const queue = (p: { html?: string; title?: string }) => {
    pending.current = { ...pending.current, ...p };
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  };

  useEffect(() => {
    const vis = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      flush();
    };
  }, [flush]);

  if (!note) {
    return (
      <div className="flex h-full items-center justify-center">
        <button className="btn" onClick={onBack}>
          یادداشت پیدا نشد
        </button>
      </div>
    );
  }
  const book = notebooks.find((b) => b.id === note.notebookId);
  const board = boards.find((b) => b.id === note.boardId);
  const node = board?.nodes.find((n) => n.id === note.nodeId);
  const bd = boards.find((b) => b.id === pickBoard);

  return (
    <div className="keyboard-viewport bg-bg fixed inset-0 z-40 flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <button
          className="icon-btn"
          onClick={() => {
            flush();
            onBack();
          }}
        >
          <Icon name="arrowRight" size={20} />
        </button>
        <input
          className="min-w-0 flex-1 bg-transparent text-xl font-extrabold outline-none"
          placeholder="عنوان یادداشت"
          dir="auto"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            queue({ title: e.target.value });
          }}
        />
        <button className={cn("icon-btn", note.pinned && "active")} onClick={() => updateNote(noteId, { pinned: !note.pinned, updatedAt: note.updatedAt })}>
          <Icon name="pin" size={18} />
        </button>
        <button className="icon-btn" onClick={() => setSheet("more")}>
          <Icon name="more" size={20} stroke={3} />
        </button>
      </div>

      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-2">
        <button className="chip" onClick={() => setSheet("book")} style={book ? { color: book.color, borderColor: book.color } : undefined}>
          {book ? `${book.emoji} ${book.name}` : "📓 دفترچه"}
        </button>
        <button className={cn("chip", node && "active")} onClick={() => setSheet("link")}>
          <Icon name="fork" size={13} /> {node ? `${node.data.emoji} ${node.data.title}` : "اتصال به مرحله"}
        </button>
        <span className="text-muted ms-auto shrink-0 text-[11px]">{saved ? `ذخیره شد • ${relTime(note.updatedAt)}` : "در حال ذخیره..."}</span>
      </div>

      <div
        className="bg-bg2 border-line mx-3 mb-3 min-h-0 flex-1 overflow-hidden rounded-3xl border"
        style={note.color ? { borderColor: note.color } : undefined}
      >
        <RichEditor value={initial.current} dir={settings.editorDir} placeholder="بنویس..." onChange={(html) => queue({ html })} autofocus={!note.html && !note.title} />
      </div>

      {/* notebook picker */}
      <Sheet open={sheet === "book"} onClose={() => setSheet(null)} title="انتخاب دفترچه">
        <div className="space-y-2 pt-1">
          <button className={cn("card flex w-full items-center gap-3 p-3.5 text-sm font-bold", !note.notebookId && "!border-accent")} onClick={() => { updateNote(noteId, { notebookId: null, updatedAt: note.updatedAt }); setSheet(null); }}>
            بدون دفترچه
          </button>
          {notebooks.map((b) => (
            <button key={b.id} className={cn("card flex w-full items-center gap-3 p-3.5 text-sm font-bold", note.notebookId === b.id && "!border-accent")} onClick={() => { updateNote(noteId, { notebookId: b.id, updatedAt: note.updatedAt }); setSheet(null); }}>
              <span className="text-xl">{b.emoji}</span> {b.name}
            </button>
          ))}
        </div>
      </Sheet>

      {/* link to node */}
      <Sheet open={sheet === "link"} onClose={() => { setSheet(null); setPickBoard(null); }} title="اتصال به رود‌مپ">
        <div className="space-y-2 pt-1">
          {note.boardId && (
            <button className="btn btn-danger w-full" onClick={() => { updateNote(noteId, { boardId: null, nodeId: null, updatedAt: note.updatedAt }); setSheet(null); }}>
              حذف اتصال فعلی
            </button>
          )}
          {!bd &&
            boards.map((b) => (
              <button key={b.id} className="card flex w-full items-center gap-3 p-3.5 text-sm font-bold" onClick={() => setPickBoard(b.id)}>
                <span className="text-xl">{b.emoji}</span> {b.name}
                <Icon name="chevronLeft" size={16} className="text-muted ms-auto" />
              </button>
            ))}
          {boards.length === 0 && <p className="text-muted py-6 text-center text-sm">اول یک رود‌مپ بساز.</p>}
          {bd && (
            <>
              <button className="chip" onClick={() => setPickBoard(null)}>
                <Icon name="arrowRight" size={14} /> {bd.name}
              </button>
              <button className="card flex w-full items-center gap-3 p-3.5 text-sm font-bold" onClick={() => { updateNote(noteId, { boardId: bd.id, nodeId: null, updatedAt: note.updatedAt }); setSheet(null); setPickBoard(null); }}>
                کل رود‌مپ
              </button>
              {bd.nodes.map((n) => (
                <button key={n.id} className={cn("card flex w-full items-center gap-3 p-3.5 text-sm font-bold", note.nodeId === n.id && "!border-accent")} onClick={() => { updateNote(noteId, { boardId: bd.id, nodeId: n.id, updatedAt: note.updatedAt }); setSheet(null); setPickBoard(null); toast("به مرحله وصل شد"); }}>
                  <span className="text-xl">{n.data.emoji}</span> {n.data.title}
                </button>
              ))}
            </>
          )}
        </div>
      </Sheet>

      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} title="گزینه‌های یادداشت">
        <div className="space-y-4 pt-1">
          <div>
            <label className="label">رنگ یادداشت</label>
            <ColorDots value={note.color} onChange={(c) => updateNote(noteId, { color: c, updatedAt: note.updatedAt })} colors={PALETTE} />
            {note.color && (
              <button className="chip mt-2" onClick={() => updateNote(noteId, { color: null, updatedAt: note.updatedAt })}>
                بدون رنگ
              </button>
            )}
          </div>
          <button className="card flex w-full items-center gap-3 p-3.5 text-sm font-bold" onClick={() => { setSheet(null); setRemOpen(true); }}>
            <Icon name="bell" size={20} className="text-warn" /> یادآور برای این یادداشت
          </button>
          <button
            className="btn btn-danger w-full"
            onClick={async () => {
              setSheet(null);
              if (await confirmDialog("این یادداشت حذف شود؟")) {
                if (timer.current) clearTimeout(timer.current);
                pending.current = {};
                removeNote(noteId);
                onBack();
              }
            }}
          >
            <Icon name="trash" size={18} /> حذف یادداشت
          </button>
        </div>
      </Sheet>

      <ReminderSheet open={remOpen} onClose={() => setRemOpen(false)} preset={{ title: title || "مرور یادداشت", noteId, boardId: note.boardId, nodeId: note.nodeId, repeat: "once" }} />
    </div>
  );
}
