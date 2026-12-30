"use client";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { ColorDots, Empty, EmojiPicker, Fab, Sheet, TopBar, confirmDialog } from "@/components/ui/kit";
import { useNav } from "@/lib/nav";
import { INBOX_ID, useApp } from "@/lib/store";
import { cn, faNum, relTime, stripHtml } from "@/lib/utils";

export function NotesView() {
  const { notes, notebooks, boards, addNote, addNotebook, updateNotebook, removeNotebook, updateNote } = useApp();
  const push = useNav((s) => s.push);
  const [nb, setNb] = useState<string>("all");
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [mgr, setMgr] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("📓");
  const [color, setColor] = useState("#7c5cff");

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return notes
      .filter((n) => (nb === "all" ? true : nb === "none" ? !n.notebookId : n.notebookId === nb))
      .filter((n) => !t || n.title.toLowerCase().includes(t) || stripHtml(n.html).toLowerCase().includes(t))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }, [notes, nb, q]);

  const create = () => {
    const n = addNote({ notebookId: nb !== "all" && nb !== "none" ? nb : null });
    push({ name: "note", id: n.id });
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar
        title="یادداشت‌ها"
        sub={`${faNum(notes.length)} یادداشت`}
        right={
          <div className="flex gap-2">
            <button className={cn("icon-btn", searching && "active")} onClick={() => { setSearching((v) => !v); setQ(""); }}>
              <Icon name="search" size={19} />
            </button>
            <button className="icon-btn" onClick={() => setMgr(true)}>
              <Icon name="book" size={19} />
            </button>
          </div>
        }
      />
      {searching && (
        <div className="px-4 pb-2">
          <input className="input" placeholder="جستجو در عنوان و متن..." value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
      )}
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
        <button className={cn("chip", nb === "all" && "active")} onClick={() => setNb("all")}>
          همه
        </button>
        {notebooks.map((n) => (
          <button key={n.id} className={cn("chip", nb === n.id && "active")} onClick={() => setNb(n.id)}>
            {n.emoji} {n.name}
          </button>
        ))}
        <button className={cn("chip", nb === "none" && "active")} onClick={() => setNb("none")}>
          بدون دفترچه
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-32">
        {list.length === 0 ? (
          <Empty icon="note" title="یادداشتی اینجا نیست" hint="یادداشت‌های کامل با متن غنی، کد، عکس، امضا و چک‌لیست بساز و به دفترچه یا مرحله‌ای از رود‌مپ وصلش کن." action={<button className="btn btn-primary" onClick={create}><Icon name="plus" size={18} /> یادداشت جدید</button>} />
        ) : (
          <div className="columns-2 gap-3 [&>*]:mb-3">
            {list.map((n) => {
              const book = notebooks.find((b) => b.id === n.notebookId);
              const board = boards.find((b) => b.id === n.boardId);
              const node = board?.nodes.find((x) => x.id === n.nodeId);
              const text = stripHtml(n.html);
              const img = /<img[^>]+src="([^"]+)"/i.exec(n.html)?.[1];
              return (
                <div
                  key={n.id}
                  role="button"
                  onClick={() => push({ name: "note", id: n.id })}
                  className="card relative inline-block w-full break-inside-avoid overflow-hidden text-right"
                  style={n.color ? { borderColor: n.color, background: `color-mix(in srgb, ${n.color} 10%, var(--surface))` } : undefined}
                >
                  {img && <img src={img} alt="" className="h-24 w-full object-cover" />}
                  <div className="p-3">
                    <div className="flex items-start gap-1.5">
                      <div className="line-clamp-2 flex-1 text-[14px] leading-6 font-extrabold" dir="auto">
                        {n.title || "بدون عنوان"}
                      </div>
                      {n.pinned && <Icon name="pin" size={14} className="text-accent mt-1 shrink-0" />}
                    </div>
                    {text && (
                      <p className="text-muted mt-1 line-clamp-4 text-xs leading-5" dir="auto">
                        {text}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {book && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `color-mix(in srgb, ${book.color} 22%, transparent)`, color: book.color }}>
                          {book.emoji} {book.name}
                        </span>
                      )}
                      {node && (
                        <span className="bg-surface2 text-muted rounded-full px-2 py-0.5 text-[10px] font-bold">
                          {node.data.emoji} {node.data.title}
                        </span>
                      )}
                    </div>
                    <div className="text-muted mt-1.5 flex items-center justify-between text-[10px]">
                      {relTime(n.updatedAt)}
                      <button
                        className="p-1"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateNote(n.id, { pinned: !n.pinned, updatedAt: n.updatedAt });
                        }}
                      >
                        <Icon name="pin" size={14} className={n.pinned ? "text-accent" : ""} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <Fab onClick={create} label="یادداشت" />

      <Sheet open={mgr} onClose={() => setMgr(false)} title="دفترچه‌ها">
        <div className="space-y-3 pt-1">
          {notebooks.map((n) => (
            <div key={n.id} className="card flex items-center gap-2 p-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl text-lg" style={{ background: `color-mix(in srgb, ${n.color} 25%, transparent)` }}>
                {n.emoji}
              </span>
              <input className="min-w-0 flex-1 bg-transparent text-sm font-bold outline-none" value={n.name} onChange={(e) => updateNotebook(n.id, { name: e.target.value })} />
              <span className="text-muted text-xs">{faNum(notes.filter((x) => x.notebookId === n.id).length)}</span>
              {n.id !== INBOX_ID && (
                <button
                  className="icon-btn !h-9 !w-9 text-danger"
                  onClick={async () => {
                    if (await confirmDialog("دفترچه حذف شود؟ یادداشت‌ها حذف نمی‌شوند.")) {
                      if (nb === n.id) setNb("all");
                      removeNotebook(n.id);
                    }
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              )}
            </div>
          ))}
          <div className="card space-y-3 p-3">
            <div className="text-muted text-xs font-bold">دفترچه جدید</div>
            <EmojiPicker value={emoji} onChange={setEmoji} />
            <ColorDots value={color} onChange={setColor} />
            <div className="flex gap-2">
              <input className="input" placeholder="مثلاً: آموزش جاوااسکریپت" value={name} onChange={(e) => setName(e.target.value)} />
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (!name.trim()) return;
                  addNotebook(name.trim(), emoji, color);
                  setName("");
                }}
              >
                <Icon name="plus" size={18} />
              </button>
            </div>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
