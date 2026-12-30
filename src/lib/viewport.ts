"use client";
import { useEffect } from "react";

/** Keep fixed editors inside the visible WebView when the IME is open. */
export function useVisualViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--visible-height", (viewport?.height ?? window.innerHeight) + "px");
        root.style.setProperty("--visible-top", (viewport?.offsetTop ?? 0) + "px");
      });
    };
    const nativeIme = (event: Event) => {
      const height = (event as CustomEvent<number>).detail;
      if (height > 0) root.style.setProperty("--native-visible-height", height + "px");
      else root.style.removeProperty("--native-visible-height");
    };
    window.addEventListener("masir-ime", nativeIme);
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("masir-ime", nativeIme);
      root.style.removeProperty("--native-visible-height");
      root.style.removeProperty("--visible-height");
      root.style.removeProperty("--visible-top");
    };
  }, []);
}
