"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { useBackClose } from "@/lib/back";
import { PALETTE } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./Icon";

/* ------------------------------------------------------------------ Sheet */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  full,
  right,
  overlay = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  full?: boolean;
  right?: ReactNode;
  overlay?: boolean;
}) {
  useBackClose(open, onClose);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  return createPortal(
    <div className={cn("fixed inset-0 flex items-end justify-center", overlay ? "z-[90]" : "z-[60]")}>
      <div className="fade-in absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          "slide-up bg-bg2 border-line relative flex w-full max-w-2xl flex-col rounded-t-[1.75rem] border-t shadow-2xl",
          full ? "h-[94dvh]" : "max-h-[90dvh]"
        )}
      >
        <div className="flex justify-center pt-2.5">
          <div className="bg-line h-1.5 w-10 rounded-full" style={{ background: "var(--muted)", opacity: 0.35 }} />
        </div>
        {(title || right) && (
          <div className="flex items-center justify-between gap-2 px-5 pt-2 pb-2">
            <div className="text-lg font-extrabold">{title}</div>
            <div className="flex items-center gap-2">
              {right}
              <button className="icon-btn" onClick={onClose} aria-label="بستن">
                <Icon name="x" size={18} />
              </button>
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <div className="border-line border-t px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ Toast */
interface ToastState {
  items: { id: number; msg: string }[];
  push: (msg: string) => void;
}
const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  push: (msg) => {
    const id = Date.now() + Math.random();
    set({ items: [...get().items, { id, msg }] });
    setTimeout(() => set({ items: get().items.filter((i) => i.id !== id) }), 2600);
  },
}));
export const toast = (msg: string) => useToastStore.getState().push(msg);

export function Toaster() {
  const items = useToastStore((s) => s.items);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4">
      {items.map((i) => (
        <div
          key={i.id}
          className="pop-in bg-surface2 border-line rounded-2xl border px-4 py-2.5 text-sm font-semibold shadow-xl"
        >
          {i.msg}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Confirm */
interface ConfirmState {
  msg: string | null;
  danger: boolean;
  resolve: ((v: boolean) => void) | null;
}
const useConfirmStore = create<ConfirmState>(() => ({ msg: null, danger: true, resolve: null }));
export const confirmDialog = (msg: string, danger = true) =>
  new Promise<boolean>((resolve) => useConfirmStore.setState({ msg, resolve, danger }));

export function ConfirmHost() {
  const { msg, resolve, danger } = useConfirmStore();
  const close = (v: boolean) => {
    resolve?.(v);
    useConfirmStore.setState({ msg: null, resolve: null });
  };
  useBackClose(!!msg, () => close(false));
  if (!msg) return null;
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
      <div className="fade-in absolute inset-0 bg-black/60" onClick={() => close(false)} />
      <div className="card pop-in relative w-full max-w-sm p-5 shadow-2xl">
        <p className="mb-5 text-base leading-7 font-semibold">{msg}</p>
        <div className="flex gap-2">
          <button className={cn("btn flex-1", danger ? "btn-danger" : "btn-primary")} onClick={() => close(true)}>
            تأیید
          </button>
          <button className="btn flex-1" onClick={() => close(false)}>
            انصراف
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ small bits */
const EMOJIS = [
  "🗺️","🚀","💻","⚛️","🐍","📚","🎯","🏆","🌱","💪","🧠","🎨","⚡","🔥","⭐","📝","🛠️","🧩","🌐","📱","🎧","☕","🏃","🍎","💡","📅","🔬","🧪","🎓","🏁","🌙","❤️","🎮","📷","✈️","💰","🧘","🔑","📦","🌈",
];

export function EmojiPicker({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" dir="rtl">
      {EMOJIS.map((e) => (
        <button
          key={e}
          type="button"
          onClick={() => onChange(e)}
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xl",
            value === e ? "border-accent bg-accent/20" : "border-line bg-surface2"
          )}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

export function ColorDots({
  value,
  onChange,
  colors = PALETTE,
  size = 30,
}: {
  value: string | null;
  onChange: (c: string) => void;
  colors?: string[];
  size?: number;
}) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          style={{ background: c, width: size, height: size }}
          className={cn(
            "flex items-center justify-center rounded-full border-2 transition-transform active:scale-90",
            value === c ? "scale-110 border-white shadow-lg" : "border-transparent"
          )}
          aria-label={c}
        >
          {value === c && <Icon name="check" size={14} stroke={3} className="text-white" />}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-grad" : "bg-surface2 border-line border")}
    >
      <span
        className={cn(
          "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all",
          checked ? "right-0.5" : "right-[1.35rem]"
        )}
      />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
}) {
  return (
    <div className="bg-surface2 border-line flex rounded-2xl border p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-xl px-2 py-2 text-sm font-bold transition-all",
            value === o.value ? "bg-grad text-white shadow" : "text-muted"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, hint, action }: { icon: IconName; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <div className="bg-grad mb-4 flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-lg">
        <Icon name={icon} size={30} />
      </div>
      <div className="mb-1 text-lg font-extrabold">{title}</div>
      {hint && <p className="text-muted mb-5 text-sm leading-6">{hint}</p>}
      {action}
    </div>
  );
}

export function TopBar({
  title,
  onBack,
  right,
  sub,
}: {
  title: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 pt-3 pb-2">
      {onBack && (
        <button className="icon-btn" onClick={onBack} aria-label="بازگشت">
          <Icon name="arrowRight" size={20} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-xl font-extrabold">{title}</div>
        {sub && <div className="text-muted truncate text-xs">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Fab({ onClick, icon = "plus", label }: { onClick: () => void; icon?: IconName; label?: string }) {
  return (
    <button
      onClick={onClick}
      className="bg-grad fixed bottom-[calc(5.4rem)] left-5 z-30 flex h-14 items-center justify-center gap-2 rounded-2xl px-5 font-bold text-white shadow-[0_12px_28px_-8px_var(--accent)] active:scale-95"
      style={{ minWidth: "3.5rem" }}
    >
      <Icon name={icon} size={24} />
      {label}
    </button>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("bg-surface2 h-2 overflow-hidden rounded-full", className)}>
      <div className="bg-grad h-full rounded-full transition-all" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}
