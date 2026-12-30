export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function stripHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<img[^>]*>/gi, " [تصویر] ")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function checklistProgress(html: string): { total: number; done: number } {
  if (!html) return { total: 0, done: 0 };
  const total = (html.match(/data-type="taskItem"/g) || []).length;
  const done = (html.match(/data-checked="true"/g) || []).length;
  return { total, done: Math.min(done, total) };
}

export function isHtmlEmpty(html: string): boolean {
  return !html || (stripHtml(html) === "" && !/<img/i.test(html));
}

const faDate = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" });
const faShort = new Intl.DateTimeFormat("fa-IR", { month: "short", day: "numeric" });
const faTime = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false });
const faWeekday = new Intl.DateTimeFormat("fa-IR", { weekday: "long" });

export const fmtDate = (t: number | Date) => faDate.format(t);
export const fmtShort = (t: number | Date) => faShort.format(t);
export const fmtTime = (t: number | Date) => faTime.format(t);
export const fmtWeekday = (t: number | Date) => faWeekday.format(t);
export const faNum = (n: number | string) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

export function relTime(t: number): string {
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "همین الان";
  if (m < 60) return `${faNum(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${faNum(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${faNum(d)} روز پیش`;
  return fmtShort(t);
}

export const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const DAY_NAMES = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
export const DAY_SHORT = ["ی", "د", "س", "چ", "پ", "ج", "ش"];

/** Next time a reminder will fire (ms) or null. */
export function nextFire(r: { time: string; date: string; repeat: string; days: number[]; enabled: boolean }): number | null {
  if (!r.enabled) return null;
  const [hh, mm] = r.time.split(":").map(Number);
  const now = new Date();
  if (r.repeat === "once") {
    if (!r.date) return null;
    const [y, mo, d] = r.date.split("-").map(Number);
    const t = new Date(y, mo - 1, d, hh, mm, 0, 0).getTime();
    return t > Date.now() ? t : null;
  }
  for (let i = 0; i < 8; i++) {
    const c = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hh, mm, 0, 0);
    if (c.getTime() <= Date.now()) continue;
    if (r.repeat === "daily" || r.days.includes(c.getDay())) return c.getTime();
  }
  return null;
}

export function vibrate(ms = 12) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
  } catch {
    /* ignore */
  }
}
