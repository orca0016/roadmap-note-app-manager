"use client";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo, useContext } from "react";
import { NodeActions } from "./NodeActions";
import { Icon } from "@/components/ui/Icon";
import { STATUS_META, type StepNode as StepNodeT } from "@/lib/types";
import { checklistProgress, cn, faNum, isHtmlEmpty } from "@/lib/utils";

function Handles({ selected }: { selected?: boolean }) {
  return (
    <>
      <Handle isConnectableStart={!!selected} id="t" type="source" position={Position.Top} className="step-handle" />
      <Handle isConnectableStart={!!selected} id="r" type="source" position={Position.Right} className="step-handle" />
      <Handle isConnectableStart={!!selected} id="b" type="source" position={Position.Bottom} className="step-handle" />
      <Handle isConnectableStart={!!selected} id="l" type="source" position={Position.Left} className="step-handle" />
    </>
  );
}

function StepNodeView({ id, data, selected }: NodeProps<StepNodeT>) {
  const actions = useContext(NodeActions);
  const d = data;
  const st = STATUS_META[d.status];
  const prog = checklistProgress(d.content);
  const hasContent = !isHtmlEmpty(d.content);
  const cls = cn(
    "step-node",
    d.shape,
    d.status,
    selected && "selected",
    d.current && "current",
    d.highlight && "highlight"
  );
  const style = { "--c": d.color } as React.CSSProperties;

  const badge = d.current ? (
    <div className="bg-grad absolute -top-3.5 right-3 z-10 flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-lg" style={{ background: "linear-gradient(135deg,#ffb347,#ff7a59)" }}>
      📍 اینجا هستم
    </div>
  ) : null;

  const child = d.childBoardId ? (
    <div className="child-board-badge nodrag nopan" dir="rtl">
      <button className="child-board-open" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); actions.openChild(id); }} aria-label="باز کردن رودمپ داخلی">
        <Icon name="route" size={14} /> <span>رودمپ</span> <b>{faNum(Math.round((d.childProgress ?? 0) * 100))}٪</b>
        <span className="child-progress"><span style={{ width: `${(d.childProgress ?? 0) * 100}%` }} /></span>
      </button>
      <button className="child-board-edit" aria-label="ویرایش کارت" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); actions.openDetails(id); }}><Icon name="edit" size={13} /></button>
    </div>
  ) : null;

  if (d.shape === "decision") {
    return (
      <div className={cls} style={style} dir="rtl">
        <svg className="diamond" viewBox="0 0 200 130" preserveAspectRatio="none" width="100%" height="100%">
          <polygon
            points="100,3 197,65 100,127 3,65"
            fill={`color-mix(in srgb, ${d.color} 18%, var(--surface))`}
            stroke={selected ? "var(--accent)" : d.current ? "#ffb347" : d.color}
            strokeWidth={selected || d.current ? 4 : 2.5}
            strokeLinejoin="round"
          />
        </svg>
        {badge}
        <div className="relative z-[1] max-w-[130px] px-2 text-center text-[13px] leading-5 font-extrabold" dir="auto">
          {d.emoji} {d.title}
        </div>
        {child}
        <Handles selected={selected} />
      </div>
    );
  }

  if (d.shape === "terminal") {
    return (
      <div className={cls} style={style} dir="rtl">
        {badge}
        <div className="flex items-center justify-center gap-2 text-[15px] font-extrabold" dir="auto">
          <span>{d.emoji}</span>
          <span>{d.title}</span>
          {d.status === "done" && <Icon name="check" size={16} stroke={3} />}
        </div>
        {child}
        <Handles selected={selected} />
      </div>
    );
  }

  if (d.shape === "text") {
    return (
      <div className={cls} style={style} dir="rtl">
        {badge}
        <div className="text-[14px] leading-6 font-bold" dir="auto" style={{ color: d.color }}>
          {d.emoji} {d.title}
        </div>
        {child}
        <Handles selected={selected} />
      </div>
    );
  }

  return (
    <div className={cls} style={style} dir="rtl">
      {badge}
      <div className="flex items-start gap-2.5">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl"
          style={{ background: `color-mix(in srgb, ${d.color} 28%, transparent)` }}
        >
          {d.emoji}
        </div>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[14px] leading-5 font-extrabold" dir="auto">
            {d.title || "بدون عنوان"}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold" style={{ color: st.color }}>
            <span
              className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] text-white"
              style={{ background: st.color }}
            >
              {st.icon}
            </span>
            {st.label}
          </div>
        </div>
      </div>
      {prog.total > 0 && (
        <div className="mt-2.5 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/20">
            <div className="h-full rounded-full" style={{ width: `${(prog.done / prog.total) * 100}%`, background: d.color }} />
          </div>
          <span className="text-muted text-[10px] font-bold">
            {faNum(prog.done)}/{faNum(prog.total)}
          </span>
        </div>
      )}
      {(hasContent || d.hasReminder) && (
        <div className="text-muted mt-2 flex items-center gap-2">
          {hasContent && <Icon name="note" size={13} />}
          {d.hasReminder && <Icon name="bell" size={13} style={{ color: "#f59e0b" }} />}
        </div>
      )}
      {child}
      <Handles selected={selected} />
    </div>
  );
}

export default memo(StepNodeView);
