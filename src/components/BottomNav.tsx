"use client";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useNav, type Tab } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ITEMS: { tab: Tab; label: string; icon: IconName }[] = [
  { tab: "home", label: "خانه", icon: "home" },
  { tab: "boards", label: "رود‌مپ", icon: "route" },
  { tab: "notes", label: "یادداشت", icon: "note" },
  { tab: "planner", label: "برنامه", icon: "bell" },
  { tab: "settings", label: "تنظیمات", icon: "settings" },
];

export function BottomNav({ active }: { active: Tab }) {
  const setTab = useNav((s) => s.setTab);
  return (
    <nav className="bg-bg2/95 border-line relative z-30 flex border-t px-2 pt-1.5 pb-2 backdrop-blur">
      {ITEMS.map((it) => {
        const on = it.tab === active;
        return (
          <button key={it.tab} onClick={() => setTab(it.tab)} className="flex flex-1 flex-col items-center gap-0.5 py-1">
            <span className={cn("flex h-8 w-14 items-center justify-center rounded-2xl transition-all", on ? "bg-grad text-white shadow-[0_6px_16px_-6px_var(--accent)]" : "text-muted")}>
              <Icon name={it.icon} size={21} />
            </span>
            <span className={cn("text-[10.5px] font-bold", on ? "text-fg" : "text-muted")}>{it.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
