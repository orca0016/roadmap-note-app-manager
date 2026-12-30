"use client";
import { useState } from "react";
import { BoardForm } from "@/components/board/BoardForm";
import { boardStats } from "./BoardsView";
import { Icon } from "@/components/ui/Icon";
import { Progress } from "@/components/ui/kit";
import { useNav } from "@/lib/nav";
import { useApp } from "@/lib/store";
import { TEMPLATES } from "@/lib/templates";
import { faNum, fmtDate, fmtTime, fmtWeekday, nextFire, relTime, stripHtml, todayKey } from "@/lib/utils";
import { FocusTimer } from "./PlannerView";

export function HomeView() {
  const { boards, notes, reminders, focusLog, addBoard } = useApp();
  const { push, setTab } = useNav();
  const [form, setForm] = useState(false);

  const hour = new Date().getHours();
  const greet = hour < 5 ? "شب بخیر 🌙" : hour < 12 ? "صبح بخیر ☀️" : hour < 17 ? "ظهر بخیر 🌤️" : hour < 20 ? "عصر بخیر 🌇" : "شب بخیر 🌙";
  const today = focusLog[todayKey()] ?? 0;
  const upcoming = reminders
    .map((r) => ({ r, t: nextFire(r) }))
    .filter((x): x is { r: (typeof reminders)[number]; t: number } => x.t !== null)
    .sort((a, b) => a.t - b.t)
    .slice(0, 3);
  const withCurrent = boards.filter((b) => b.nodes.some((n) => n.data.current));
  const recent = notes.slice(0, 3);

  const quickStart = (tid: string) => {
    const t = TEMPLATES.find((x) => x.id === tid)!;
    const built = t.build();
    const b = addBoard({ name: t.name, emoji: t.emoji, color: t.color, nodes: built.nodes, edges: built.edges });
    push({ name: "board", id: b.id });
  };

  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-28">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex-1">
          <div className="text-muted text-sm font-bold">{greet}</div>
          <div className="text-2xl font-extrabold">
            <span className="text-grad">مسیر</span> تو، قدم به قدم
          </div>
          <div className="text-muted text-xs">
            {fmtWeekday(Date.now())}، {fmtDate(Date.now())}
          </div>
        </div>
        <div className="card flex flex-col items-center px-3.5 py-2">
          <Icon name="flame" size={20} className="text-warn" />
          <div className="text-sm font-extrabold">{faNum(today)}′</div>
          <div className="text-muted text-[10px]">تمرکز امروز</div>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-2.5">
        {(
          [
            ["route", "رود‌مپ جدید", () => setForm(true)],
            ["note", "یادداشت", () => { const n = useApp.getState().addNote(); push({ name: "note", id: n.id }); }],
            ["bell", "یادآور", () => setTab("planner")],
          ] as const
        ).map(([ic, l, fn]) => (
          <button key={l} className="card flex flex-col items-center gap-2 py-4 active:scale-95" onClick={fn}>
            <div className="bg-grad flex h-11 w-11 items-center justify-center rounded-2xl text-white">
              <Icon name={ic} size={22} />
            </div>
            <span className="text-xs font-bold">{l}</span>
          </button>
        ))}
      </div>

      {boards.length === 0 ? (
        <section className="mb-5">
          <div className="mb-2 text-base font-extrabold">🚀 با یک قالب شروع کن</div>
          <div className="grid grid-cols-2 gap-2.5">
            {TEMPLATES.filter((t) => t.id !== "blank").map((t) => (
              <button key={t.id} className="card p-3.5 text-right active:scale-95" onClick={() => quickStart(t.id)}>
                <div className="text-3xl">{t.emoji}</div>
                <div className="mt-1.5 text-sm font-extrabold">{t.name}</div>
                <div className="text-muted text-[11px]">{t.desc}</div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-base font-extrabold">📍 ادامه مسیر</div>
            <button className="text-accent text-xs font-bold" onClick={() => setTab("boards")}>
              همه
            </button>
          </div>
          <div className="space-y-2.5">
            {(withCurrent.length ? withCurrent : boards.slice(0, 3)).slice(0, 4).map((b) => {
              const s = boardStats(b, boards);
              return (
                <button
                  key={b.id}
                  className="card flex w-full items-center gap-3 p-3.5 text-right active:scale-[0.98]"
                  onClick={() => push({ name: "board", id: b.id, focusNode: s.current?.id })}
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl" style={{ background: `color-mix(in srgb, ${b.color} 24%, transparent)` }}>
                    {b.emoji}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">{b.name}</div>
                    <div className="truncate text-xs font-bold" style={{ color: s.current ? "#ffb347" : "var(--muted)" }}>
                      {s.current ? `📍 ${s.current.data.title}` : "مرحله فعلی مشخص نشده"}
                    </div>
                    <Progress value={s.pct} className="mt-2 !h-1.5" />
                  </div>
                  <Icon name="chevronLeft" size={18} className="text-muted" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="mb-5">
        <div className="mb-2 text-base font-extrabold">⏱️ تمرکز</div>
        <FocusTimer />
      </section>

      {upcoming.length > 0 && (
        <section className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-base font-extrabold">⏰ یادآورهای بعدی</div>
            <button className="text-accent text-xs font-bold" onClick={() => setTab("planner")}>
              همه
            </button>
          </div>
          <div className="space-y-2">
            {upcoming.map(({ r, t }) => (
              <div key={r.id} className="card flex items-center gap-3 p-3">
                <Icon name="bell" size={18} className="text-warn" />
                <div className="min-w-0 flex-1 truncate text-sm font-bold">{r.title}</div>
                <div className="text-muted text-xs">
                  {fmtWeekday(t)} {fmtTime(t)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-base font-extrabold">📝 آخرین یادداشت‌ها</div>
            <button className="text-accent text-xs font-bold" onClick={() => setTab("notes")}>
              همه
            </button>
          </div>
          <div className="space-y-2">
            {recent.map((n) => (
              <button key={n.id} className="card flex w-full items-center gap-3 p-3 text-right" onClick={() => push({ name: "note", id: n.id })}>
                <Icon name="note" size={18} className="text-accent" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold" dir="auto">{n.title || "بدون عنوان"}</div>
                  <div className="text-muted truncate text-xs" dir="auto">{stripHtml(n.html).slice(0, 70) || relTime(n.updatedAt)}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <BoardForm open={form} onClose={() => setForm(false)} onCreated={(b) => push({ name: "board", id: b.id })} />
    </div>
  );
}
