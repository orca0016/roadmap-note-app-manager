"use client";
import { useState } from "react";
import { BoardForm } from "@/components/board/BoardForm";
import { Icon } from "@/components/ui/Icon";
import { Empty, EmojiPicker, Fab, Progress, Sheet, TopBar, confirmDialog } from "@/components/ui/kit";
import { useNav } from "@/lib/nav";
import { boardProgress, isNestedBoard } from "@/lib/boardProgress";
import { useApp } from "@/lib/store";
import type { Board } from "@/lib/types";
import { cn, faNum, relTime } from "@/lib/utils";

export function boardStats(b: Board, boards: Board[] = [b]) {
  const real = b.nodes.filter((n) => n.data.shape !== "text");
  const done = real.filter((n) => n.data.status === "done").length;
  const current = b.nodes.find((n) => n.data.current);
  return { total: real.length, done, pct: boardProgress(b, boards), current };
}

export function BoardCard({ b, onOpen, onMenu }: { b: Board; onOpen: () => void; onMenu?: () => void }) {
  const boards = useApp(s => s.boards);
  const s = boardStats(b, boards);
  return (
    <div className="card relative overflow-hidden p-4 text-right" onClick={onOpen} role="button">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: b.color }} />
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl" style={{ background: `color-mix(in srgb, ${b.color} 24%, transparent)` }}>
          {b.emoji}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-extrabold">{b.name}</div>
          <div className="text-muted text-xs">
            {faNum(s.total)} مرحله • {relTime(b.updatedAt)}
          </div>
        </div>
        {onMenu && (
          <button
            className="icon-btn !h-9 !w-9"
            onClick={(e) => {
              e.stopPropagation();
              onMenu();
            }}
          >
            <Icon name="more" size={18} stroke={3} />
          </button>
        )}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Progress value={s.pct} className="flex-1" />
        <span className="text-xs font-extrabold">{faNum(Math.round(s.pct * 100))}٪</span>
      </div>
      {s.current && (
        <div className="mt-2.5 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold" style={{ background: "rgba(255,179,71,.15)", color: "#ffb347" }}>
          📍 {s.current.data.emoji} {s.current.data.title}
        </div>
      )}
    </div>
  );
}

export function BoardsView() {
  const { boards, categories, addCategory, updateCategory, removeCategory, saveBoard, removeBoard, duplicateBoard } = useApp();
  const push = useNav((s) => s.push);
  const [cat, setCat] = useState<string | "all" | "none">("all");
  const [form, setForm] = useState(false);
  const [editBoard, setEditBoard] = useState<Board | null>(null);
  const [menuBoard, setMenuBoard] = useState<Board | null>(null);
  const [catSheet, setCatSheet] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [newEmoji, setNewEmoji] = useState("📁");

  const roots = boards.filter(b => !isNestedBoard(b, boards));
  const list = roots.filter((b) => (cat === "all" ? true : cat === "none" ? !b.categoryId : b.categoryId === cat));
  const uncategorized = boards.some((b) => !b.categoryId) && categories.length > 0;

  return (
    <div className="flex h-full flex-col">
      <TopBar
        title="رود‌مپ‌های من"
        sub={`${faNum(roots.length)} برد`}
        right={
          <button className="icon-btn" onClick={() => setCatSheet(true)} aria-label="دسته‌بندی‌ها">
            <Icon name="folder" size={19} />
          </button>
        }
      />
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
        <button className={cn("chip", cat === "all" && "active")} onClick={() => setCat("all")}>
          همه
        </button>
        {categories.map((c) => (
          <button key={c.id} className={cn("chip", cat === c.id && "active")} onClick={() => setCat(c.id)}>
            {c.emoji} {c.name}
          </button>
        ))}
        {uncategorized && (
          <button className={cn("chip", cat === "none" && "active")} onClick={() => setCat("none")}>
            بدون دسته
          </button>
        )}
        <button className="chip" onClick={() => setCatSheet(true)}>
          <Icon name="plus" size={14} /> دسته
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-32">
        {list.length === 0 ? (
          <Empty
            icon="route"
            title="هنوز رود‌مپی نداری"
            hint="یک مسیر یادگیری یا برنامه زندگی بساز؛ مرحله‌ها را به هم وصل کن، یادداشت و کد اضافه کن و موقعیتت را علامت بزن."
            action={
              <button className="btn btn-primary" onClick={() => setForm(true)}>
                <Icon name="plus" size={18} /> ساخت رود‌مپ
              </button>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((b) => (
              <BoardCard key={b.id} b={b} onOpen={() => push({ name: "board", id: b.id })} onMenu={() => setMenuBoard(b)} />
            ))}
          </div>
        )}
      </div>
      <Fab onClick={() => setForm(true)} label="رود‌مپ جدید" />

      <BoardForm
        open={form}
        onClose={() => setForm(false)}
        defaultCategory={cat !== "all" && cat !== "none" ? cat : null}
        onCreated={(b) => push({ name: "board", id: b.id })}
      />
      <BoardForm open={!!editBoard} onClose={() => setEditBoard(null)} board={editBoard} />

      <Sheet open={!!menuBoard} onClose={() => setMenuBoard(null)} title={menuBoard?.name}>
        <div className="space-y-2 pt-1">
          <button className="card flex w-full items-center gap-3 p-3.5 text-sm font-bold" onClick={() => { push({ name: "board", id: menuBoard!.id }); setMenuBoard(null); }}>
            <Icon name="route" size={20} className="text-accent" /> باز کردن
          </button>
          <button className="card flex w-full items-center gap-3 p-3.5 text-sm font-bold" onClick={() => { setEditBoard(menuBoard); setMenuBoard(null); }}>
            <Icon name="edit" size={20} className="text-accent" /> ویرایش نام، آیکون و دسته
          </button>
          <button className="card flex w-full items-center gap-3 p-3.5 text-sm font-bold" onClick={() => { duplicateBoard(menuBoard!.id); setMenuBoard(null); }}>
            <Icon name="copy" size={20} className="text-accent" /> ساخت کپی
          </button>
          <button
            className="card text-danger flex w-full items-center gap-3 p-3.5 text-sm font-bold"
            onClick={async () => {
              const b = menuBoard!;
              setMenuBoard(null);
              if (await confirmDialog(`رود‌مپ «${b.name}» حذف شود؟`)) removeBoard(b.id);
            }}
          >
            <Icon name="trash" size={20} /> حذف
          </button>
        </div>
      </Sheet>

      <Sheet open={catSheet} onClose={() => setCatSheet(false)} title="دسته‌بندی‌ها">
        <div className="space-y-3 pt-1">
          {categories.map((c) => (
            <div key={c.id} className="card flex items-center gap-2 p-2.5">
              <span className="text-xl">{c.emoji}</span>
              <input className="min-w-0 flex-1 bg-transparent text-sm font-bold outline-none" value={c.name} onChange={(e) => updateCategory(c.id, { name: e.target.value })} />
              <button
                className="icon-btn !h-9 !w-9 text-danger"
                onClick={async () => {
                  if (await confirmDialog("دسته حذف شود؟ رود‌مپ‌های آن حذف نمی‌شوند.")) {
                    if (cat === c.id) setCat("all");
                    removeCategory(c.id);
                  }
                }}
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
          <div className="card space-y-2.5 p-3">
            <div className="text-muted text-xs font-bold">دسته جدید</div>
            <EmojiPicker value={newEmoji} onChange={setNewEmoji} />
            <div className="flex gap-2">
              <input className="input" placeholder="مثلاً: برنامه‌نویسی" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (!newCat.trim()) return;
                  addCategory(newCat.trim(), newEmoji);
                  setNewCat("");
                }}
              >
                <Icon name="plus" size={18} />
              </button>
            </div>
          </div>
          <p className="text-muted text-xs leading-6">برای انتقال یک رود‌مپ به دسته دیگر، از منوی «⋯» روی کارت آن، گزینه ویرایش را بزن.</p>
        </div>
      </Sheet>
    </div>
  );
}
