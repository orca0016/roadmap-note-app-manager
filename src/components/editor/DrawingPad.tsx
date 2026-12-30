"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackClose } from "@/lib/back";
import { Icon } from "@/components/ui/Icon";
import { ColorDots } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

type Tool = "pen" | "marker" | "eraser";
interface Pt {
  x: number;
  y: number;
}
interface Stroke {
  tool: Tool;
  color: string;
  width: number;
  pts: Pt[];
}
type Bg = "transparent" | "white" | "paper";

const COLORS = ["#111827", "#1d4ed8", "#dc2626", "#16a34a", "#f59e0b", "#7c3aed", "#ec4899", "#ffffff"];

function paint(ctx: CanvasRenderingContext2D, s: Stroke) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = s.tool === "marker" ? s.width * 2.2 : s.width;
  if (s.tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
    ctx.lineWidth = s.width * 2;
  } else {
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.globalAlpha = s.tool === "marker" ? 0.4 : 1;
  }
  const p = s.pts;
  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0].x, p[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.length > 1) {
    ctx.beginPath();
    ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i].x + p[i + 1].x) / 2;
      const my = (p[i].y + p[i + 1].y) / 2;
      ctx.quadraticCurveTo(p[i].x, p[i].y, mx, my);
    }
    ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

export function DrawingPad({
  open,
  onClose,
  onDone,
  title = "نقاشی / امضا",
}: {
  open: boolean;
  onClose: () => void;
  onDone: (dataUrl: string) => void;
  title?: string;
}) {
  useBackClose(open, onClose);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const redoStack = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });

  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#111827");
  const [width, setWidth] = useState(4);
  const [bg, setBg] = useState<Bg>("transparent");
  const [, force] = useState(0);

  const render = useCallback(() => {
    const c = canvasRef.current;
    const base = baseRef.current;
    if (!c || !base) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h, dpr } = size.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (current.current) paint(ctx, current.current);
    void w;
    void h;
  }, []);

  const rebuildBase = useCallback(() => {
    const base = baseRef.current;
    if (!base) return;
    const ctx = base.getContext("2d");
    if (!ctx) return;
    const { dpr } = size.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, base.width, base.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    strokes.current.forEach((s) => paint(ctx, s));
    render();
  }, [render]);

  // size the canvas
  useEffect(() => {
    if (!open || !mounted) return;
    const wrap = wrapRef.current;
    const c = canvasRef.current;
    if (!wrap || !c) return;
    const apply = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      size.current = { w: r.width, h: r.height, dpr };
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      c.style.width = r.width + "px";
      c.style.height = r.height + "px";
      const base = document.createElement("canvas");
      base.width = c.width;
      base.height = c.height;
      baseRef.current = base;
      rebuildBase();
    };
    apply();
    const ro = new ResizeObserver(() => apply());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [open, mounted, rebuildBase]);

  useEffect(() => {
    if (open) {
      strokes.current = [];
      redoStack.current = [];
      current.current = null;
      setBg("transparent");
    }
  }, [open]);

  const pos = (e: React.PointerEvent): Pt => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    current.current = { tool, color, width, pts: [pos(e)] };
    render();
  };
  const move = (e: React.PointerEvent) => {
    if (!current.current) return;
    current.current.pts.push(pos(e));
    render();
  };
  const up = () => {
    const s = current.current;
    if (!s) return;
    current.current = null;
    strokes.current.push(s);
    redoStack.current = [];
    const base = baseRef.current;
    const ctx = base?.getContext("2d");
    if (base && ctx) {
      ctx.setTransform(size.current.dpr, 0, 0, size.current.dpr, 0, 0);
      paint(ctx, s);
    }
    render();
    force((n) => n + 1);
  };

  const undo = () => {
    const s = strokes.current.pop();
    if (s) redoStack.current.push(s);
    rebuildBase();
    force((n) => n + 1);
  };
  const redo = () => {
    const s = redoStack.current.pop();
    if (s) strokes.current.push(s);
    rebuildBase();
    force((n) => n + 1);
  };
  const clear = () => {
    strokes.current = [];
    redoStack.current = [];
    rebuildBase();
    force((n) => n + 1);
  };

  const finish = () => {
    const c = canvasRef.current;
    if (!c || strokes.current.length === 0) return onClose();
    const { dpr, w, h } = size.current;
    let sx = 0,
      sy = 0,
      sw = c.width,
      sh = c.height;
    if (bg === "transparent") {
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      strokes.current.forEach((s) => {
        const pad = s.width * 2;
        s.pts.forEach((p) => {
          minX = Math.min(minX, p.x - pad);
          minY = Math.min(minY, p.y - pad);
          maxX = Math.max(maxX, p.x + pad);
          maxY = Math.max(maxY, p.y + pad);
        });
      });
      const m = 12;
      sx = Math.max(0, Math.floor((minX - m) * dpr));
      sy = Math.max(0, Math.floor((minY - m) * dpr));
      sw = Math.min(c.width - sx, Math.ceil((maxX - minX + 2 * m) * dpr));
      sh = Math.min(c.height - sy, Math.ceil((maxY - minY + 2 * m) * dpr));
    }
    const out = document.createElement("canvas");
    const scale = Math.min(1, 1400 / Math.max(sw, sh));
    out.width = Math.max(1, Math.round(sw * scale));
    out.height = Math.max(1, Math.round(sh * scale));
    const ctx = out.getContext("2d")!;
    if (bg !== "transparent") {
      ctx.fillStyle = bg === "white" ? "#ffffff" : "#fffdf3";
      ctx.fillRect(0, 0, out.width, out.height);
      if (bg === "paper") {
        ctx.strokeStyle = "rgba(90,120,200,0.25)";
        ctx.lineWidth = 1;
        const step = 32 * dpr * scale;
        for (let y = step; y < out.height; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(out.width, y);
          ctx.stroke();
        }
      }
    }
    ctx.drawImage(c, sx, sy, sw, sh, 0, 0, out.width, out.height);
    void w;
    void h;
    onDone(out.toDataURL("image/png"));
  };

  if (!open || !mounted) return null;

  const bgStyle: React.CSSProperties =
    bg === "white"
      ? { background: "#fff" }
      : bg === "paper"
        ? {
            background:
              "repeating-linear-gradient(#fffdf3 0 31px, rgba(90,120,200,.25) 31px 32px)",
          }
        : {
            backgroundColor: "#d9dbe8",
            backgroundImage:
              "linear-gradient(45deg,#fff 25%,transparent 25%,transparent 75%,#fff 75%),linear-gradient(45deg,#fff 25%,transparent 25%,transparent 75%,#fff 75%)",
            backgroundSize: "20px 20px",
            backgroundPosition: "0 0,10px 10px",
          };

  return createPortal(
    <div className="bg-bg fixed inset-0 z-[80] flex flex-col" dir="rtl">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <button className="icon-btn" onClick={onClose} aria-label="بستن">
          <Icon name="x" />
        </button>
        <div className="flex-1 text-lg font-extrabold">{title}</div>
        <button className="btn btn-primary" onClick={finish}>
          <Icon name="check" size={18} /> درج
        </button>
      </div>

      <div className="relative mx-3 min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/10 shadow-inner" style={bgStyle}>
        <div ref={wrapRef} className="absolute inset-0">
          <canvas
            ref={canvasRef}
            className="draw absolute inset-0"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        </div>
      </div>

      <div className="space-y-3 px-4 pt-3 pb-4">
        <div className="flex items-center gap-2">
          {(
            [
              ["pen", "pen"],
              ["marker", "highlighter"],
              ["eraser", "eraser"],
            ] as const
          ).map(([t, ic]) => (
            <button key={t} className={cn("icon-btn", tool === t && "active")} onClick={() => setTool(t)}>
              <Icon name={ic} size={20} />
            </button>
          ))}
          <div className="bg-line mx-1 h-6 w-px" />
          <button className="icon-btn" onClick={undo} disabled={!strokes.current.length}>
            <Icon name="undo" size={18} />
          </button>
          <button className="icon-btn" onClick={redo} disabled={!redoStack.current.length}>
            <Icon name="redo" size={18} />
          </button>
          <button className="icon-btn" onClick={clear}>
            <Icon name="trash" size={18} />
          </button>
          <div className="flex-1" />
          <div className="flex gap-1">
            {(
              [
                ["transparent", "شفاف"],
                ["white", "سفید"],
                ["paper", "خط‌دار"],
              ] as const
            ).map(([b, l]) => (
              <button key={b} className={cn("chip", bg === b && "active")} onClick={() => setBg(b)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <ColorDots value={color} onChange={(c) => { setColor(c); if (tool === "eraser") setTool("pen"); }} colors={COLORS} size={28} />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-muted text-xs font-bold">ضخامت</span>
          <input
            type="range"
            min={1}
            max={32}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
            className="accent-accent flex-1"
            dir="ltr"
          />
          <span className="bg-surface2 flex h-9 w-9 items-center justify-center rounded-full">
            <span className="rounded-full" style={{ width: Math.max(3, width), height: Math.max(3, width), background: tool === "eraser" ? "#888" : color, maxWidth: 30, maxHeight: 30 }} />
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
