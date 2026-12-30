"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { ColorDots, EmojiPicker, Sheet, toast } from "@/components/ui/kit";
import { useApp } from "@/lib/store";
import { TEMPLATES } from "@/lib/templates";
import type { Board } from "@/lib/types";
import { cn } from "@/lib/utils";

export function BoardForm({
  open,
  onClose,
  board,
  defaultCategory,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  board?: Board | null;
  defaultCategory?: string | null;
  onCreated?: (b: Board) => void;
}) {
  const { categories, addBoard, saveBoard } = useApp();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🗺️");
  const [color, setColor] = useState("#7c5cff");
  const [cat, setCat] = useState<string | null>(null);
  const [tpl, setTpl] = useState("blank");

  useEffect(() => {
    if (!open) return;
    setName(board?.name ?? "");
    setEmoji(board?.emoji ?? "🗺️");
    setColor(board?.color ?? "#7c5cff");
    setCat(board ? board.categoryId : (defaultCategory ?? null));
    setTpl("blank");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, board?.id]);

  const save = () => {
    const nm = name.trim();
    if (!nm) return toast("یک نام برای رود‌مپ بنویس");
    if (board) {
      saveBoard(board.id, { name: nm, emoji, color, categoryId: cat });
      toast("ذخیره شد");
      onClose();
      return;
    }
    const t = TEMPLATES.find((x) => x.id === tpl) ?? TEMPLATES[0];
    const built = t.build();
    const b = addBoard({ name: nm, emoji, color, categoryId: cat, nodes: built.nodes, edges: built.edges });
    onClose();
    onCreated?.(b);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={board ? "ویرایش رود‌مپ" : "رود‌مپ جدید"}
      footer={
        <button className="btn btn-primary w-full" onClick={save}>
          <Icon name="check" size={18} /> {board ? "ذخیره" : "ساخت رود‌مپ"}
        </button>
      }
    >
      <div className="space-y-4 pt-2">
        <div>
          <label className="label">نام</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: مسیر یادگیری ری‌اکت" autoFocus />
        </div>
        <div>
          <label className="label">آیکون</label>
          <EmojiPicker value={emoji} onChange={setEmoji} />
        </div>
        <div>
          <label className="label">رنگ</label>
          <ColorDots value={color} onChange={setColor} />
        </div>
        <div>
          <label className="label">دسته‌بندی</label>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            <button className={cn("chip", cat === null && "active")} onClick={() => setCat(null)}>
              بدون دسته
            </button>
            {categories.map((c) => (
              <button key={c.id} className={cn("chip", cat === c.id && "active")} onClick={() => setCat(c.id)}>
                {c.emoji} {c.name}
              </button>
            ))}
          </div>
        </div>
        {!board && (
          <div>
            <label className="label">شروع از قالب</label>
            <div className="grid grid-cols-2 gap-2.5">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setTpl(t.id);
                    if (t.id !== "blank") {
                      setEmoji(t.emoji);
                      setColor(t.color);
                      if (!name.trim()) setName(t.name);
                    }
                  }}
                  className={cn("card p-3 text-right", tpl === t.id && "!border-accent bg-accent/10")}
                >
                  <div className="text-2xl">{t.emoji}</div>
                  <div className="mt-1 text-sm font-extrabold">{t.name}</div>
                  <div className="text-muted text-[11px]">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
