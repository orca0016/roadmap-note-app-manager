"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Segmented, Sheet, toast, confirmDialog } from "@/components/ui/kit";
import { requestNotificationPermission } from "@/lib/notify";
import { useApp } from "@/lib/store";
import type { RepeatKind, Reminder } from "@/lib/types";
import { DAY_NAMES, DAY_SHORT, cn, nextFire, todayKey, fmtDate, fmtTime } from "@/lib/utils";

export function ReminderSheet({
  open,
  onClose,
  reminder,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  reminder?: Reminder | null;
  preset?: Partial<Reminder>;
}) {
  const { addReminder, updateReminder, removeReminder, boards } = useApp();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [time, setTime] = useState("20:00");
  const [date, setDate] = useState(todayKey());
  const [repeat, setRepeat] = useState<RepeatKind>("daily");
  const [days, setDays] = useState<number[]>([]);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [nodeId, setNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const r = reminder ?? ({ ...preset } as Partial<Reminder>);
    setTitle(r.title ?? "");
    setBody(r.body ?? "");
    setTime(r.time ?? "20:00");
    setDate(r.date ?? todayKey());
    setRepeat(r.repeat ?? (preset?.nodeId ? "once" : "daily"));
    if (!reminder && (r.repeat === "once" || preset?.nodeId) && !preset?.time) {
      const nxt = new Date(Date.now() + 3600e3);
      setTime(`${String(nxt.getHours()).padStart(2, "0")}:00`);
      setDate(todayKey(nxt));
    }
    setDays(r.days ?? []);
    setBoardId(r.boardId ?? null);
    setNodeId(r.nodeId ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reminder?.id]);

  const board = boards.find((b) => b.id === boardId);

  const save = async () => {
    if (repeat === "weekly" && days.length === 0) return toast("حداقل یک روز هفته را انتخاب کن");
    if (repeat === "once") {
      const [y, m, d] = date.split("-").map(Number);
      const [hh, mm] = time.split(":").map(Number);
      if (new Date(y, m - 1, d, hh, mm).getTime() <= Date.now()) return toast("زمان انتخابی گذشته است");
    }
    await requestNotificationPermission();
    const data = {
      title: title.trim() || board?.nodes.find((n) => n.id === nodeId)?.data.title || "یادآور",
      body: body.trim(),
      time,
      date,
      repeat,
      days,
      boardId,
      nodeId,
      enabled: true,
    };
    if (reminder) updateReminder(reminder.id, data);
    else addReminder(data);
    const nf = nextFire({ ...data });
    toast(nf ? `یادآور تنظیم شد • ${fmtDate(nf)} ${fmtTime(nf)}` : "یادآور ذخیره شد");
    onClose();
  };

  return (
    <Sheet
      overlay
      open={open}
      onClose={onClose}
      title={reminder ? "ویرایش یادآور" : "یادآور جدید"}
      footer={
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1" onClick={save}>
            <Icon name="bell" size={18} /> ذخیره یادآور
          </button>
          {reminder && (
            <button
              className="btn btn-danger"
              onClick={async () => {
                if (await confirmDialog("این یادآور حذف شود؟")) {
                  removeReminder(reminder.id);
                  onClose();
                }
              }}
            >
              <Icon name="trash" size={18} />
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4 pt-2">
        <div>
          <label className="label">عنوان</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: مرور جاوااسکریپت" />
        </div>
        <div>
          <label className="label">متن اعلان (اختیاری)</label>
          <input className="input" value={body} onChange={(e) => setBody(e.target.value)} placeholder="وقتشه! ۳۰ دقیقه تمرین کن" />
        </div>
        <div>
          <label className="label">تکرار</label>
          <Segmented
            value={repeat}
            onChange={setRepeat}
            options={[
              { value: "once", label: "یک‌بار" },
              { value: "daily", label: "هر روز" },
              { value: "weekly", label: "روزهای هفته" },
            ]}
          />
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="label">ساعت</label>
            <input type="time" className="input text-center" value={time} onChange={(e) => setTime(e.target.value)} dir="ltr" />
          </div>
          {repeat === "once" && (
            <div className="flex-1">
              <label className="label">تاریخ</label>
              <input type="date" className="input text-center" value={date} min={todayKey()} onChange={(e) => setDate(e.target.value)} dir="ltr" />
            </div>
          )}
        </div>
        {repeat === "weekly" && (
          <div>
            <label className="label">روزها</label>
            <div className="grid grid-cols-7 gap-1.5">
              {[6, 0, 1, 2, 3, 4, 5].map((d) => (
                <button
                  key={d}
                  title={DAY_NAMES[d]}
                  onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}
                  className={cn("rounded-xl border py-2.5 text-sm font-extrabold", days.includes(d) ? "bg-grad border-transparent text-white" : "bg-surface2 border-line text-muted")}
                >
                  {DAY_SHORT[d]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="card space-y-3 p-3">
          <div className="text-muted text-xs font-bold">اتصال به مسیر (اختیاری)</div>
          <select
            className="input"
            value={boardId ?? ""}
            onChange={(e) => {
              setBoardId(e.target.value || null);
              setNodeId(null);
            }}
          >
            <option value="">— بدون اتصال —</option>
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.emoji} {b.name}
              </option>
            ))}
          </select>
          {board && (
            <select className="input" value={nodeId ?? ""} onChange={(e) => setNodeId(e.target.value || null)}>
              <option value="">کل رود‌مپ</option>
              {board.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.data.emoji} {n.data.title}
                </option>
              ))}
            </select>
          )}
          <p className="text-muted text-xs leading-5">با لمس اعلان، مستقیم به همان مرحله می‌روی.</p>
        </div>
      </div>
    </Sheet>
  );
}
