import { useEffect, useRef } from "react";

const handlers: (() => void)[] = [];

export function pushBack(fn: () => void) {
  handlers.push(fn);
  return () => {
    const i = handlers.indexOf(fn);
    if (i >= 0) handlers.splice(i, 1);
  };
}

export function runBack(): boolean {
  const h = handlers.pop();
  if (h) {
    h();
    return true;
  }
  return false;
}

/** While `open` is true the Android back button calls `onClose` first. */
export function useBackClose(open: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!open) return;
    return pushBack(() => ref.current());
  }, [open]);
}
