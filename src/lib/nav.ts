import { create } from "zustand";

export type Tab = "home" | "boards" | "notes" | "planner" | "settings";
export type Route =
  | { name: Tab }
  | { name: "board"; id: string; focusNode?: string }
  | { name: "note"; id: string };

interface NavState {
  stack: Route[];
  push: (r: Route) => void;
  pop: () => boolean;
  setTab: (t: Tab) => void;
  replace: (r: Route) => void;
}

export const useNav = create<NavState>((set, get) => ({
  stack: [{ name: "home" }],
  push: (r) => set({ stack: [...get().stack, r] }),
  replace: (r) => set({ stack: [...get().stack.slice(0, -1), r] }),
  pop: () => {
    const s = get().stack;
    if (s.length <= 1) return false;
    set({ stack: s.slice(0, -1) });
    return true;
  },
  setTab: (t) => set({ stack: [{ name: t }] }),
}));

export const TABS: Tab[] = ["home", "boards", "notes", "planner", "settings"];
export const isTabRoute = (r: Route) => (TABS as string[]).includes(r.name);
