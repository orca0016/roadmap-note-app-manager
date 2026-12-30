import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

interface FloatingBubblePlugin {
  hasPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
  setDockMode(o: { mode: "half" | "full" }): Promise<void>;
  isRunning(): Promise<{ running: boolean; dismissed: boolean }>;
  syncSnapshot(o: { notes: unknown[]; ids: string[]; books: unknown[] }): Promise<void>;
  pendingEdits(): Promise<{ entries: { opId: string; id: string; title: string; html: string; notebookId: string; baseUpdatedAt: number; ts: number }[] }>;
  ackEdits(o: { ids: string[] }): Promise<void>;
  drainPending(): Promise<{ notes: { text: string; ts: number }[] }>;
  setSystemBars(o: { color: string; darkIcons: boolean }): Promise<void>;
  addListener(event: "quickNote", cb: () => void): Promise<PluginListenerHandle>;
}

export const FloatingBubble = registerPlugin<FloatingBubblePlugin>("FloatingBubble");

export const isAndroid = () => typeof window !== "undefined" && Capacitor.getPlatform() === "android";
export const isNativeApp = () => typeof window !== "undefined" && Capacitor.isNativePlatform();

export async function setSystemBars(color: string, darkIcons: boolean) {
  if (!isAndroid()) return;
  try {
    await FloatingBubble.setSystemBars({ color, darkIcons });
  } catch {
    /* ignore */
  }
}

export async function openExternal(url: string) {
  if (isNativeApp()) {
    window.location.href = url;
  } else {
    window.open(url, "_blank", "noopener");
  }
}

/** Save/share a text file (backup). */
export async function saveTextFile(filename: string, text: string): Promise<void> {
  if (isNativeApp()) {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const res = await Filesystem.writeFile({
      path: filename,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: filename, url: res.uri, dialogTitle: "ذخیره / ارسال پشتیبان" });
    return;
  }
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function onAppResume(cb: () => void): Promise<() => void> {
  if (!isNativeApp()) return () => {};
  const { App } = await import("@capacitor/app");
  const h = await App.addListener("appStateChange", (s) => {
    if (s.isActive) cb();
  });
  return () => {
    h.remove();
  };
}
