"use client";
import { useEffect, useState } from "react";
import { ReminderSheet } from "@/components/ReminderSheet";
import { Icon } from "@/components/ui/Icon";
import { Empty, Fab, Switch, TopBar, toast } from "@/components/ui/kit";
import { notificationPermission, requestNotificationPermission } from "@/lib/notify";
import { useApp } from "@/lib/store";
import type { Reminder } from "@/lib/types";
import { DAY_SHORT, cn, faNum, fmtDate, fmtTime, nextFire, todayKey } from "@/lib/utils";

const PRESETS = [15, 25, 45, 50, 90];

export function repeatLabel(r: Reminder) {
  if (r.repeat === "once") return `یک‌بار • ${r.date}`;
  if (r.repeat === "daily") return "هر روز";
  return r.days.length === 7 ? "هر روز" : "هفتگی • " + [6, 0, 1, 2, 3, 4, 5].filter((d) => r.days.includes(d)).map((d) => DAY_SHORT[d]).join("، ");
}

export function FocusTimer() {
  const { focus, startFocus, finishFocus, focusLog } = useApp();
  const [minutes, setMinutes] = useState(25);
  const [label, setLabel] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!focus) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [focus]);

  const today = focusLog[todayKey()] ?? 0;
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { k: todayKey(d), v: focusLog[todayKey(d)] ?? 0, d };
  });
  const max = Math.max(60, ...last7.map((x) => x.v));

  if (focus) {
    const total = focus.endsAt - focus.startedAt;
    const left = Math.max(0, focus.endsAt - now);
    const frac = total ? 1 - left / total : 1;
    const mm = Math.floor(left / 60000);
    const ss = Math.floor((left % 60000) / 1000);
    const R = 70;
    const C = 2 * Math.PI * R;
    return (
      <div className="card p-5 text-center">
        <div className="text-muted mb-2 text-sm font-bold">{focus.label || "جلسه تمرکز"}</div>
        <div className="relative mx-auto h-44 w-44">
          <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
            <circle cx="80" cy="80" r={R} fill="none" stroke="var(--surface2)" strokeWidth="10" />
            <circle cx="80" cy="80" r={R} fill="none" stroke="url(#fg)" strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
            <defs>
              <linearGradient id="fg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="var(--accent)" />
                <stop offset="1" stopColor="var(--accent2)" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-4xl font-extrabold tabular-nums" dir="ltr">
              {faNum(String(mm).padStart(2, "0"))}:{faNum(String(ss).padStart(2, "0"))}
            </div>
            <div className="text-muted text-xs">تا پایان</div>
          </div>
        </div>
        <p className="text-muted mt-3 text-xs leading-6">می‌توانی از اپ خارج شوی؛ وقتی زمان تمام شود اعلان می‌گیری.</p>
        <button className="btn btn-danger mt-3" onClick={() => finishFocus(false)}>
          <Icon name="stop" size={16} /> لغو جلسه
        </button>
      </div>
    );
  }

  return (
    <div className="card space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="bg-grad flex h-11 w-11 items-center justify-center rounded-2xl text-white">
          <Icon name="timer" size={22} />
        </div>
        <div className="flex-1">
          <div className="font-extrabold">تایمر تمرکز</div>
          <div className="text-muted text-xs">امروز {faNum(today)} دقیقه تمرکز داشتی 🔥</div>
        </div>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {PRESETS.map((p) => (
          <button key={p} className={cn("chip", minutes === p && "active")} onClick={() => setMinutes(p)}>
            {faNum(p)} دقیقه
          </button>
        ))}
      </div>
      <input className="input" placeholder="روی چی تمرکز می‌کنی؟ (اختیاری)" value={label} onChange={(e) => setLabel(e.target.value)} />
      <button
        className="btn btn-primary w-full"
        onClick={async () => {
          await requestNotificationPermission();
          const s = Date.now();
          startFocus({ startedAt: s, endsAt: s + minutes * 60000, minutes, label: label.trim() });
        }}
      >
        <Icon name="play" size={16} fill /> شروع {faNum(minutes)} دقیقه
      </button>
      <div className="flex items-end justify-between gap-1.5 pt-1">
        {last7.map((x) => (
          <div key={x.k} className="flex flex-1 flex-col items-center gap-1">
            <div className="bg-surface2 flex h-16 w-full items-end overflow-hidden rounded-lg">
              <div className="bg-grad w-full rounded-lg" style={{ height: `${(x.v / max) * 100}%` }} />
            </div>
            <span className="text-muted text-[10px]">{DAY_SHORT[x.d.getDay()]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlannerView() {
  const { reminders, updateReminder, boards } = useApp();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Reminder | null>(null);
  const [perm, setPerm] = useState<string>("granted");

  useEffect(() => {
    void notificationPermission().then(setPerm);
  }, []);

  const sorted = [...reminders].sort((a, b) => {
    const na = nextFire(a) ?? Infinity;
    const nb = nextFire(b) ?? Infinity;
    return na - nb;
  });

  return (
    <div className="flex h-full flex-col">
      <TopBar title="برنامه‌ریزی" sub="یادآورها و تایمر تمرکز" />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-32">
        {perm === "denied" || perm === "prompt" ? (
          <div className="card flex items-center gap-3 border-warn/40 p-3.5">
            <Icon name="bellOff" size={22} className="text-warn" />
            <div className="flex-1 text-xs leading-6">برای دریافت اعلان باید اجازه نوتیفیکیشن را بدهی.</div>
            <button
              className="btn btn-primary !px-3 !py-2 text-xs"
              onClick={async () => {
                const ok = await requestNotificationPermission();
                setPerm(ok ? "granted" : "denied");
                if (!ok) toast("از تنظیمات گوشی اجازه اعلان را فعال کن");
              }}
            >
              فعال‌سازی
            </button>
          </div>
        ) : null}

        <FocusTimer />

        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-base font-extrabold">⏰ یادآورها</div>
            <button className="chip active" onClick={() => { setEdit(null); setOpen(true); }}>
              <Icon name="plus" size={14} /> جدید
            </button>
          </div>
          {sorted.length === 0 ? (
            <Empty icon="bell" title="یادآوری تنظیم نشده" hint="مثلاً هر روز ساعت ۲۰ برای مطالعه، یا فردا صبح برای شروع یک مرحله از رود‌مپ. حتی وقتی اپ بسته است اعلان می‌آید." />
          ) : (
            <div className="space-y-2.5">
              {sorted.map((r) => {
                const nf = nextFire(r);
                const board = boards.find((b) => b.id === r.boardId);
                const node = board?.nodes.find((n) => n.id === r.nodeId);
                return (
                  <div key={r.id} className={cn("card flex items-center gap-3 p-3.5", !r.enabled && "opacity-55")} onClick={() => { setEdit(r); setOpen(true); }} role="button">
                    <div className="text-center">
                      <div className="text-2xl leading-none font-extrabold tabular-nums">{faNum(r.time)}</div>
                    </div>
                    <div className="bg-line h-9 w-px" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-extrabold">{r.title}</div>
                      <div className="text-muted truncate text-xs">{repeatLabel(r)}</div>
                      {node && <div className="text-accent mt-0.5 truncate text-[11px] font-bold">{node.data.emoji} {node.data.title}</div>}
                      {nf && r.enabled && <div className="text-muted mt-0.5 text-[10px]">بعدی: {fmtDate(nf)} {fmtTime(nf)}</div>}
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Switch checked={r.enabled} onChange={(v) => updateReminder(r.id, { enabled: v })} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <Fab onClick={() => { setEdit(null); setOpen(true); }} label="یادآور" icon="bell" />
      <ReminderSheet open={open} onClose={() => setOpen(false)} reminder={edit} />
    </div>
  );
}

