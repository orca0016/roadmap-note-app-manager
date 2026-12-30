"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RichEditor } from "@/components/editor/RichEditor";
import { ReminderSheet } from "@/components/ReminderSheet";
import { Icon } from "@/components/ui/Icon";
import { ColorDots, EmojiPicker, Segmented, confirmDialog } from "@/components/ui/kit";
import { useBackClose } from "@/lib/back";
import { useApp } from "@/lib/store";
import { STATUS_META, type NodeShape, type NodeStatus, type StepData } from "@/lib/types";
import { cn, DAY_SHORT, faNum, fmtShort, relTime, stripHtml } from "@/lib/utils";

type Tab = "content" | "settings" | "links";

const SHAPES: { v: NodeShape; label: string }[] = [
  { v: "step", label: "مرحله" },
  { v: "decision", label: "تصمیم" },
  { v: "terminal", label: "شروع/پایان" },
  { v: "text", label: "برچسب متنی" },
];

export function NodeSheet({
  open,
  nodeId,
  boardId,
  data,
  onPatch,
  onDelete,
  onClose,
  onOpenNote,
  childBoardId,
  onRoadmap,
}: {
  open: boolean;
  nodeId: string | null;
  boardId: string;
  data: StepData | null;
  onPatch: (patch: Partial<StepData>) => void;
  onDelete: () => void;
  onClose: () => void;
  onOpenNote: (noteId: string) => void;
  childBoardId?: string;
  onRoadmap: () => void;
}) {
  const [tab, setTab] = useState<Tab>("content");
  const [mounted, setMounted] = useState(false);
  const [remOpen, setRemOpen] = useState(false);
  const [editRem, setEditRem] = useState<string | null>(null);
  const settings = useApp((s) => s.settings);
  const reminders = useApp((s) => s.reminders);
  const notes = useApp((s) => s.notes);
  const addNote = useApp((s) => s.addNote);

  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const patchRef = useRef(onPatch);
  patchRef.current = onPatch;

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (open) setTab("content");
  }, [open, nodeId]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      patchRef.current({ content: pending.current });
      pending.current = null;
    }
  }, []);

  const close = useCallback(() => {
    flush();
    onClose();
  }, [flush, onClose]);

  useBackClose(open && !remOpen, close);

  if (!open || !mounted || !data || !nodeId) return null;

  const nodeReminders = reminders.filter((r) => r.boardId === boardId && r.nodeId === nodeId);
  const nodeNotes = notes.filter((n) => n.boardId === boardId && n.nodeId === nodeId);
  const st = STATUS_META[data.status];

  return createPortal(
    <div className="keyboard-viewport bg-bg fixed inset-0 z-[70] flex flex-col" dir="rtl">
      {/* header */}
      <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
        <button className="icon-btn" onClick={close} aria-label="بستن">
          <Icon name="arrowRight" size={20} />
        </button>
        <button
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-2xl"
          style={{ background: `color-mix(in srgb, ${data.color} 25%, var(--surface))`, border: `2px solid ${data.color}` }}
          onClick={() => setTab("settings")}
        >
          {data.emoji}
        </button>
        <input
          className="min-w-0 flex-1 bg-transparent text-lg font-extrabold outline-none"
          value={data.title}
          dir="auto"
          onChange={(e) => onPatch({ title: e.target.value })}
          placeholder="عنوان مرحله"
        />
        <button
          className="chip"
          style={{ color: st.color, borderColor: st.color }}
          onClick={() => {
            const order: NodeStatus[] = ["todo", "doing", "done", "blocked"];
            onPatch({ status: order[(order.indexOf(data.status) + 1) % 4] });
          }}
        >
          {st.icon} {st.label}
        </button>
      </div>

      {/* tabs */}
      <div className="px-4 pb-2">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "content", label: "محتوا" },
            { value: "settings", label: "ظاهر و وضعیت" },
            { value: "links", label: `ارتباط‌ها${nodeReminders.length + nodeNotes.length ? ` (${faNum(nodeReminders.length + nodeNotes.length)})` : ""}` },
          ]}
        />
      </div>

      <div className="px-4 pb-2 shrink-0">
        <button className="chip" onClick={() => { flush(); onRoadmap(); }}><Icon name="route" size={15} /> {childBoardId ? "باز کردن رودمپ داخلی" : "ساخت رودمپ داخلی"}</button>
      </div>
      <div className="min-h-0 flex-1">
        {tab === "content" && (
          <div className="bg-bg2 border-line mx-3 mb-3 h-[calc(100%-0.75rem)] overflow-hidden rounded-3xl border">
            <RichEditor
              key={nodeId}
              value={data.content}
              dir={settings.editorDir}
              placeholder="یادداشت، تودو‌لیست، کد، عکس... هر چیزی که برای این مرحله لازم داری"
              onChange={(html) => {
                pending.current = html;
                if (timer.current) clearTimeout(timer.current);
                timer.current = setTimeout(flush, 500);
              }}
            />
          </div>
        )}

        {tab === "settings" && (
          <div className="h-full space-y-5 overflow-y-auto px-4 pb-8">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                className={cn("card flex items-center gap-2 p-3.5 text-right", data.current && "!border-[#ffb347]")}
                onClick={() => onPatch({ current: !data.current })}
              >
                <span className="text-2xl">📍</span>
                <div>
                  <div className="text-sm font-extrabold">اینجا هستم</div>
                  <div className="text-muted text-[11px]">{data.current ? "فعال" : "علامت‌گذاری موقعیت من"}</div>
                </div>
              </button>
              <button
                className={cn("card flex items-center gap-2 p-3.5 text-right", data.highlight && "!border-accent")}
                onClick={() => onPatch({ highlight: !data.highlight })}
              >
                <span className="text-2xl">✨</span>
                <div>
                  <div className="text-sm font-extrabold">هایلایت</div>
                  <div className="text-muted text-[11px]">{data.highlight ? "فعال" : "درخشش دور مرحله"}</div>
                </div>
              </button>
            </div>

            <div>
              <label className="label">وضعیت</label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(STATUS_META) as NodeStatus[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => onPatch({ status: k })}
                    className={cn("flex items-center gap-2 rounded-2xl border px-3 py-3 text-sm font-bold", data.status === k ? "bg-surface2" : "bg-surface border-line")}
                    style={data.status === k ? { borderColor: STATUS_META[k].color, color: STATUS_META[k].color } : undefined}
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full text-xs text-white" style={{ background: STATUS_META[k].color }}>
                      {STATUS_META[k].icon}
                    </span>
                    {STATUS_META[k].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label">شکل</label>
              <Segmented<NodeShape> value={data.shape} onChange={(v) => onPatch({ shape: v })} options={SHAPES.map((s) => ({ value: s.v, label: s.label }))} />
            </div>
            <div>
              <label className="label">رنگ</label>
              <ColorDots value={data.color} onChange={(c) => onPatch({ color: c })} size={34} />
            </div>
            <div>
              <label className="label">آیکون</label>
              <EmojiPicker value={data.emoji} onChange={(e) => onPatch({ emoji: e })} />
            </div>
            <button
              className="btn btn-danger w-full"
              onClick={async () => {
                if (await confirmDialog("این مرحله و خطوط متصل به آن حذف شود؟")) {
                  flush();
                  onDelete();
                }
              }}
            >
              <Icon name="trash" size={18} /> حذف این مرحله
            </button>
          </div>
        )}

        {tab === "links" && (
          <div className="h-full space-y-5 overflow-y-auto px-4 pb-8">
            <section>
              <div className="mb-2 flex items-center justify-between">
                <div className="text-sm font-extrabold">⏰ یادآورها</div>
                <button
                  className="chip active"
                  onClick={() => {
                    setEditRem(null);
                    setRemOpen(true);
                  }}
                >
                  <Icon name="plus" size={14} /> افزودن
                </button>
              </div>
              {nodeReminders.length === 0 ? (
                <p className="text-muted card p-4 text-sm leading-6">برای این مرحله یادآوری تنظیم نکرده‌ای. مثلاً «هر شب ساعت ۲۰ این مرحله را مرور کن».</p>
              ) : (
                <div className="space-y-2">
                  {nodeReminders.map((r) => (
                    <button
                      key={r.id}
                      className="card flex w-full items-center gap-3 p-3.5 text-right"
                      onClick={() => {
                        setEditRem(r.id);
                        setRemOpen(true);
                      }}
                    >
                      <Icon name={r.enabled ? "bell" : "bellOff"} size={20} className={r.enabled ? "text-warn" : "text-muted"} />
                      <div className="flex-1">
                        <div className="text-sm font-bold">{r.title}</div>
                        <div className="text-muted text-xs">
                          {faNum(r.time)} •{" "}
                          {r.repeat === "once" ? r.date : r.repeat === "daily" ? "هر روز" : r.days.map((d) => DAY_SHORT[d]).join("، ")}
                        </div>
                      </div>
                      <Icon name="chevronLeft" size={16} className="text-muted" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <div className="text-sm font-extrabold">📝 یادداشت‌های مرتبط</div>
                <button
                  className="chip active"
                  onClick={() => {
                    flush();
                    const n = addNote({ title: data.title, boardId, nodeId, html: "" });
                    onOpenNote(n.id);
                  }}
                >
                  <Icon name="plus" size={14} /> یادداشت جدید
                </button>
              </div>
              {nodeNotes.length === 0 ? (
                <p className="text-muted card p-4 text-sm leading-6">یادداشتی به این مرحله وصل نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {nodeNotes.map((n) => (
                    <button
                      key={n.id}
                      className="card flex w-full items-center gap-3 p-3.5 text-right"
                      onClick={() => {
                        flush();
                        onOpenNote(n.id);
                      }}
                    >
                      <Icon name="note" size={20} className="text-accent" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{n.title || "بدون عنوان"}</div>
                        <div className="text-muted truncate text-xs">{stripHtml(n.html).slice(0, 60) || relTime(n.updatedAt)}</div>
                      </div>
                      <span className="text-muted text-[11px]">{fmtShort(n.updatedAt)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      <ReminderSheet
        open={remOpen}
        onClose={() => setRemOpen(false)}
        reminder={editRem ? reminders.find((r) => r.id === editRem) : null}
        preset={{ boardId, nodeId, title: data.title, repeat: "once" }}
      />
    </div>,
    document.body
  );
}
