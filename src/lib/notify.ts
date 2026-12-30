import { Capacitor } from "@capacitor/core";
import { LocalNotifications, Weekday } from "@capacitor/local-notifications";
import type { Reminder } from "./types";

export const isNative = () => typeof window !== "undefined" && Capacitor.isNativePlatform();

const CHANNEL = "reminders";
let channelReady = false;

async function ensureChannel() {
  if (channelReady || !isNative()) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL,
      name: "یادآورها",
      description: "یادآورهای مسیر یادگیری و برنامه روزانه",
      importance: 5,
      visibility: 1,
      vibration: true,
    });
    channelReady = true;
  } catch {
    /* ignore */
  }
}

export async function notificationPermission(): Promise<"granted" | "denied" | "prompt" | "unsupported"> {
  if (!isNative()) return typeof Notification !== "undefined" ? (Notification.permission === "default" ? "prompt" : (Notification.permission as "granted" | "denied")) : "unsupported";
  try {
    const r = await LocalNotifications.checkPermissions();
    return r.display === "granted" ? "granted" : r.display === "denied" ? "denied" : "prompt";
  } catch {
    return "unsupported";
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative()) {
    if (typeof Notification === "undefined") return false;
    const r = await Notification.requestPermission();
    return r === "granted";
  }
  try {
    const r = await LocalNotifications.requestPermissions();
    return r.display === "granted";
  } catch {
    return false;
  }
}

export async function exactAlarmStatus(): Promise<string> {
  if (!isNative()) return "n/a";
  try {
    const r = await LocalNotifications.checkExactNotificationSetting();
    return r.exact_alarm;
  } catch {
    return "n/a";
  }
}

export async function requestExactAlarm() {
  if (!isNative()) return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    /* ignore */
  }
}

const ids = (numId: number) => Array.from({ length: 7 }, (_, i) => ({ id: numId * 10 + i }));

export async function cancelReminder(r: Pick<Reminder, "numId">) {
  if (!isNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: ids(r.numId) });
  } catch {
    /* ignore */
  }
}

export async function scheduleReminder(r: Reminder) {
  if (!isNative()) return;
  await cancelReminder(r);
  if (!r.enabled) return;
  await ensureChannel();
  const [hour, minute] = r.time.split(":").map(Number);
  const base = {
    title: r.title || "یادآور",
    body: r.body || "وقتشه! مسیرت منتظرته 🚀",
    channelId: CHANNEL,
    extra: { boardId: r.boardId, nodeId: r.nodeId, noteId: r.noteId },
  };
  try {
    if (r.repeat === "once") {
      if (!r.date) return;
      const [y, mo, d] = r.date.split("-").map(Number);
      const at = new Date(y, mo - 1, d, hour, minute, 0, 0);
      if (at.getTime() <= Date.now()) return;
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: r.numId * 10, schedule: { at, allowWhileIdle: true } }],
      });
    } else if (r.repeat === "daily") {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: r.numId * 10, schedule: { on: { hour, minute }, allowWhileIdle: true } }],
      });
    } else {
      const days = r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
      await LocalNotifications.schedule({
        notifications: days.map((d) => ({
          ...base,
          id: r.numId * 10 + d,
          schedule: { on: { weekday: (d + 1) as Weekday, hour, minute }, allowWhileIdle: true },
        })),
      });
    }
  } catch {
    /* ignore – permission may be missing */
  }
}

export async function rescheduleAll(list: Reminder[]) {
  if (!isNative()) return;
  for (const r of list) await scheduleReminder(r);
}

export const FOCUS_NOTIF_ID = 99999990;

export async function scheduleFocusEnd(at: Date, title: string, body: string) {
  if (!isNative()) return;
  await ensureChannel();
  try {
    await LocalNotifications.cancel({ notifications: [{ id: FOCUS_NOTIF_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        { id: FOCUS_NOTIF_ID, title, body, channelId: CHANNEL, schedule: { at, allowWhileIdle: true }, extra: {} },
      ],
    });
  } catch {
    /* ignore */
  }
}

export async function cancelFocusEnd() {
  if (!isNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: FOCUS_NOTIF_ID }] });
  } catch {
    /* ignore */
  }
}

export async function testNotification() {
  if (!isNative()) {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("مسیر", { body: "اعلان آزمایشی ✅" });
    return;
  }
  await ensureChannel();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 99999991,
        title: "اعلان آزمایشی ✅",
        body: "اعلان‌ها روی دستگاه شما درست کار می‌کنند.",
        channelId: CHANNEL,
        schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
      },
    ],
  });
}

export type NotifExtra = { boardId?: string | null; nodeId?: string | null; noteId?: string | null };

export async function onNotificationTap(cb: (extra: NotifExtra) => void) {
  if (!isNative()) return () => {};
  const h = await LocalNotifications.addListener("localNotificationActionPerformed", (ev) => {
    cb((ev.notification.extra ?? {}) as NotifExtra);
  });
  return () => {
    h.remove();
  };
}
