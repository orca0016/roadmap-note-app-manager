"use client";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ColorDots, Segmented, Sheet, confirmDialog, toast } from "@/components/ui/kit";
import { useNav } from "@/lib/nav";
import { boardProgress, childBoardFor } from "@/lib/boardProgress";
import { NodeActions } from "./NodeActions";
import { autoLayout } from "@/lib/layout";
import { useApp } from "@/lib/store";
import { PALETTE, STATUS_META, type Board, type FlowEdge, type NodeShape, type NodeStatus, type StepData, type StepNode } from "@/lib/types";
import { cn, faNum, uid, vibrate } from "@/lib/utils";
import { BoardForm } from "./BoardForm";
import { NodeSheet } from "./NodeSheet";
import StepNodeView from "./StepNode";
import { ReminderSheet } from "@/components/ReminderSheet";

const nodeTypes = { step: StepNodeView };
const GRAY = "#8b8fb5";

const cleanNode = (n: StepNode): StepNode => {
  const { id, type, position, data } = n;
  const d = { ...data };
  delete d.hasReminder;
  delete d.childBoardId;
  delete d.childProgress;
  return { id, type, position, data: d };
};
const cleanEdge = (e: FlowEdge): FlowEdge => {
  const c = { ...e };
  delete c.selected;
  return c;
};

const NEW_NODE: Record<NodeShape, { title: string; emoji: string }> = {
  step: { title: "مرحله جدید", emoji: "📌" },
  decision: { title: "شرط؟", emoji: "🤔" },
  terminal: { title: "پایان", emoji: "🏁" },
  text: { title: "برچسب", emoji: "🏷️" },
};

type Snap = { nodes: StepNode[]; edges: FlowEdge[] };

function Canvas({ board, focusNode, onBack }: { board: Board; focusNode?: string; onBack: () => void }) {
  const boardId = board.id;
  const live = useApp((s) => s.boards.find((b) => b.id === boardId)) ?? board;
  const boards = useApp((s) => s.boards);
  const addBoard = useApp((s) => s.addBoard);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const saveBoard = useApp((s) => s.saveBoard);
  const removeBoard = useApp((s) => s.removeBoard);
  const duplicateBoard = useApp((s) => s.duplicateBoard);
  const reminders = useApp((s) => s.reminders);
  const removeReminder = useApp((s) => s.removeReminder);
  const notes = useApp((s) => s.notes);
  const updateNote = useApp((s) => s.updateNote);
  const [moving, setMoving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const push = useNav((s) => s.push);
  const rf = useReactFlow<StepNode, FlowEdge>();

  const [nodes, setNodes, onNodesChange] = useNodesState<StepNode>(board.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(board.edges);
  const [openId, setOpenId] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [addMenu, setAddMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState(false);
  const [locked, setLocked] = useState(false);
  const [colors, setColors] = useState(false);
  const [remNode, setRemNode] = useState<string | null>(null);
  const [, bump] = useState(0);

  // ------------------------------------------------------------ persistence
  const latest = useRef({ nodes, edges });
  latest.current = { nodes, edges };
  const viewportRef = useRef(board.viewport);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistNow = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    dirty.current = false;
    saveBoard(boardId, {
      nodes: latest.current.nodes.map(cleanNode),
      edges: latest.current.edges.map(cleanEdge),
      viewport: viewportRef.current,
    });
  }, [boardId, saveBoard]);

  const schedule = useCallback(() => {
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persistNow, 600);
  }, [persistNow]);

  useEffect(() => {
    const vis = () => document.visibilityState === "hidden" && persistNow();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", persistNow);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("pagehide", persistNow);
      persistNow();
    };
  }, [persistNow]);

  // ---------------------------------------------------------------- history
  const hist = useRef<{ past: Snap[]; future: Snap[] }>({ past: [], future: [] });
  const snapshot = useCallback(() => {
    hist.current.past.push({ nodes: latest.current.nodes, edges: latest.current.edges });
    if (hist.current.past.length > 60) hist.current.past.shift();
    hist.current.future = [];
    bump((n) => n + 1);
  }, []);
  const restore = (s: Snap) => {
    setNodes(s.nodes.map((n) => ({ ...n, selected: false })));
    setEdges(s.edges.map((e) => ({ ...e, selected: false })));
    schedule();
    bump((n) => n + 1);
  };
  const undo = () => {
    const p = hist.current.past.pop();
    if (!p) return;
    hist.current.future.push({ nodes: latest.current.nodes, edges: latest.current.edges });
    restore(p);
  };
  const redo = () => {
    const f = hist.current.future.pop();
    if (!f) return;
    hist.current.past.push({ nodes: latest.current.nodes, edges: latest.current.edges });
    restore(f);
  };

  // ---------------------------------------------------------------- derived
  const nodeReminderIds = useMemo(
    () => new Set(reminders.filter((r) => r.boardId === boardId && r.nodeId && r.enabled).map((r) => r.nodeId as string)),
    [reminders, boardId]
  );
  const children = useMemo(() => new Map(boards.filter(b => b.parentBoardId === boardId && b.parentNodeId)
    .map(b => [b.parentNodeId!, { id: b.id, progress: boardProgress(b, boards) }])), [boards, boardId]);
  const displayNodes = useMemo(() => !nodeReminderIds.size && !children.size ? nodes : nodes.map(n => {
    const child = children.get(n.id);
    return nodeReminderIds.has(n.id) || child ? { ...n, data: { ...n.data,
      hasReminder: nodeReminderIds.has(n.id), childBoardId: child?.id, childProgress: child?.progress
    } } : n;
  }), [nodes, nodeReminderIds, children]);
  const selNode = nodes.find((n) => n.selected) ?? null;
  const selEdge = !selNode ? (edges.find((e) => e.selected) ?? null) : null;
  const selRef = useRef<string | null>(null);
  selRef.current = selNode?.id ?? null;

  const real = nodes.filter((n) => n.data.shape !== "text" || children.has(n.id));
  const doneCount = real.filter((n) => children.has(n.id) ? children.get(n.id)?.progress === 1 : n.data.status === "done").length;
  const progress = real.length ? real.reduce((sum, n) => sum + (children.get(n.id)?.progress ?? (n.data.status === "done" ? 1 : 0)), 0) / real.length : 0;
  const currentNode = nodes.find((n) => n.data.current) ?? null;

  const [edgeLabel, setEdgeLabel] = useState("");
  useEffect(() => {
    setEdgeLabel(typeof selEdge?.label === "string" ? selEdge.label : "");
  }, [selEdge?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setColors(false), [selNode?.id]);

  const openChild = (nodeId: string, create = false) => {
    const n = latest.current.nodes.find(x => x.id === nodeId);
    if (!n) return;
    let child = childBoardFor(useApp.getState().boards, boardId, nodeId);
    if (!child && create) child = addBoard({ name: n.data.title || "رودمپ داخلی", emoji: n.data.emoji, color: n.data.color, categoryId: live.categoryId, parentBoardId: boardId, parentNodeId: nodeId });
    if (!child) return;
    const id = child.id;
    setOpenId(null);
    requestAnimationFrame(() => { persistNow(); push({ name: "board", id }); });
  };

  // ------------------------------------------------------------ node actions
  const snapPos = (p: { x: number; y: number }) =>
    settings.snapGrid ? { x: Math.round(p.x / 20) * 20, y: Math.round(p.y / 20) * 20 } : p;

  const defaultEdge = (c: { source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null }): FlowEdge => ({
    id: `e-${c.source}-${c.target}-${uid().slice(-4)}`,
    source: c.source,
    target: c.target,
    sourceHandle: c.sourceHandle ?? null,
    targetHandle: c.targetHandle ?? null,
    type: settings.edgeType,
    markerEnd: { type: MarkerType.ArrowClosed, color: GRAY, width: 18, height: 18 },
    style: { stroke: GRAY, strokeWidth: 2 },
  });

  const addNode = (shape: NodeShape, parent?: StepNode | null) => {
    snapshot();
    let pos: { x: number; y: number };
    if (parent) {
      let x = parent.position.x;
      const y = parent.position.y + (parent.measured?.height ?? 90) + 80;
      while (latest.current.nodes.some((n) => Math.abs(n.position.x - x) < 170 && Math.abs(n.position.y - y) < 80)) x += 260;
      pos = { x, y };
    } else {
      const c = rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight * 0.4 });
      pos = { x: c.x - 90 + Math.random() * 40, y: c.y - 40 + Math.random() * 40 };
    }
    const id = "n" + uid();
    const meta = NEW_NODE[shape];
    const nn: StepNode = {
      id,
      type: "step",
      position: snapPos(pos),
      selected: true,
      data: {
        title: meta.title,
        emoji: meta.emoji,
        color: parent?.data.color ?? "#7c5cff",
        status: "todo",
        shape,
        content: "",
      },
    };
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), nn]);
    if (parent) setEdges((es) => [...es.map((e) => ({ ...e, selected: false })), defaultEdge({ source: parent.id, target: id, sourceHandle: "b", targetHandle: "t" })]);
    schedule();
    setAddMenu(false);
    setOpenId(id);
    if (parent) setTimeout(() => rf.fitView({ nodes: [{ id: parent.id }, { id }], padding: 0.5, duration: 400, maxZoom: 1.1 }), 60);
  };

  const updateData = (id: string, patch: Partial<StepData>) => {
    if (["status", "current", "highlight", "color", "shape", "emoji"].some((k) => k in patch)) snapshot();
    setNodes((ns) =>
      ns.map((n) => {
        if (n.id === id) return { ...n, data: { ...n.data, ...patch } };
        if (patch.current === true && n.data.current) return { ...n, data: { ...n.data, current: false } };
        return n;
      })
    );
    schedule();
  };

  const deleteNode = (id: string) => {
    snapshot();
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
    reminders.filter((r) => r.boardId === boardId && r.nodeId === id).forEach((r) => removeReminder(r.id));
    notes.filter((n) => n.boardId === boardId && n.nodeId === id).forEach((n) => updateNote(n.id, { boardId: null, nodeId: null, updatedAt: n.updatedAt }));
    setOpenId(null);
    schedule();
  };

  const duplicateNode = (n: StepNode) => {
    snapshot();
    const id = "n" + uid();
    const copy: StepNode = {
      ...n,
      id,
      selected: true,
      position: { x: n.position.x + 40, y: n.position.y + 40 },
      data: { ...n.data, current: false, title: n.data.title + " (کپی)" },
    };
    setNodes((ns) => [...ns.map((x) => ({ ...x, selected: false })), copy]);
    schedule();
  };

  const cycleStatus = (n: StepNode) => {
    const order: NodeStatus[] = ["todo", "doing", "done", "blocked"];
    const next = order[(order.indexOf(n.data.status) + 1) % order.length];
    updateData(n.id, { status: next });
    toast(STATUS_META[next].label);
    if (settings.haptics) vibrate(15);
  };

  const gotoNode = (id: string, select = true) => {
    const n = latest.current.nodes.find((x) => x.id === id);
    if (!n) return;
    if (select) setNodes((ns) => ns.map((x) => ({ ...x, selected: x.id === id })));
    const w = n.measured?.width ?? 200;
    const h = n.measured?.height ?? 90;
    rf.setCenter(n.position.x + w / 2, n.position.y + h / 2, { zoom: 1, duration: 500 });
  };

  const gotoCurrent = () => {
    if (!currentNode) return toast("هنوز مرحله‌ای را «اینجا هستم» نکرده‌ای");
    gotoNode(currentNode.id);
  };

  useEffect(() => {
    if (!focusNode) return;
    const t = setTimeout(() => {
      gotoNode(focusNode);
      setOpenId(focusNode);
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNode]);

  // ------------------------------------------------------------- edge actions
  const patchEdge = (id: string, fn: (e: FlowEdge) => FlowEdge) => {
    snapshot();
    setEdges((es) => es.map((e) => (e.id === id ? fn(e) : e)));
    schedule();
  };
  const setEdgeColor = (e: FlowEdge, color: string) =>
    patchEdge(e.id, (x) => ({
      ...x,
      style: { ...x.style, stroke: color },
      markerEnd: x.markerEnd && typeof x.markerEnd === "object" ? { ...x.markerEnd, color } : x.markerEnd,
    }));
  const applyLabel = (e: FlowEdge, text: string) =>
    patchEdge(e.id, (x) => ({
      ...x,
      label: text || undefined,
      labelStyle: { fill: "var(--fg)", fontWeight: 700, fontSize: 12 },
      labelBgStyle: { fill: "var(--surface)", fillOpacity: 1 },
      labelBgPadding: [8, 5],
      labelBgBorderRadius: 8,
    }));

  const onConnect = useCallback(
    (c: Connection) => {
      snapshot();
      setEdges((es) => [...es, defaultEdge(c)]);
      schedule();
      if (settings.haptics) vibrate(10);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.edgeType, settings.haptics, schedule, snapshot]
  );

  const isValidConnection = useCallback(
    (c: { source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null }) =>
      c.source !== c.target &&
      !latest.current.edges.some(
        (e) => e.source === c.source && e.target === c.target && e.sourceHandle === c.sourceHandle && e.targetHandle === c.targetHandle
      ),
    []
  );

  const handleNodesChange = useCallback(
    (changes: NodeChange<StepNode>[]) => {
      onNodesChange(changes);
      if (changes.some((c) => c.type === "remove" || c.type === "add" || (c.type === "position" && c.dragging === false))) schedule();
    },
    [onNodesChange, schedule]
  );

  const runLayout = () => {
    snapshot();
    setNodes((ns) => autoLayout(ns, latest.current.edges));
    schedule();
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 500, maxZoom: 1 }), 80);
    setMenu(false);
    toast("مرتب‌سازی انجام شد (با «بازگشت» برمی‌گردد)");
  };

  const searchResults = nodes.filter((n) => !query.trim() || n.data.title.toLowerCase().includes(query.trim().toLowerCase()));

  // ------------------------------------------------------------------ render
  const actionBtn = (icon: IconName, label: string, onClick: () => void, opts?: { active?: boolean; primary?: boolean; danger?: boolean }) => (
    <button
      key={label}
      onClick={onClick}
      className={cn(
        "flex shrink-0 flex-col items-center gap-1 rounded-2xl px-3.5 py-2 text-[11px] font-bold transition-transform active:scale-90",
        opts?.primary ? "bg-grad text-white" : opts?.danger ? "text-danger" : opts?.active ? "bg-accent/20 text-accent" : "text-fg"
      )}
    >
      <Icon name={icon} size={20} />
      {label}
    </button>
  );

  return (
    <NodeActions.Provider value={{ openDetails: setOpenId, openChild }}>
    <div className="bg-bg fixed inset-0 z-40 flex flex-col">
      {/* top bar */}
      <div className="bg-bg2 border-line border-b px-3 pt-2.5 pb-2">
        <div className="flex items-center gap-2">
          <button className="icon-btn" onClick={onBack} aria-label="بازگشت">
            <Icon name="arrowRight" size={20} />
          </button>
          <button className="flex min-w-0 flex-1 items-center gap-2 text-right" onClick={() => setForm(true)}>
            <span className="text-2xl">{live.emoji}</span>
            <div className="min-w-0">
              <div className="truncate text-[15px] leading-5 font-extrabold">{live.name}</div>
              <div className="text-muted text-[11px] font-semibold">
                {faNum(doneCount)} از {faNum(real.length)} مرحله • {faNum(Math.round(progress * 100))}٪
              </div>
            </div>
          </button>
          <button className="icon-btn" disabled={!hist.current.past.length} style={{ opacity: hist.current.past.length ? 1 : 0.4 }} onClick={undo} aria-label="بازگشت عمل">
            <Icon name="undo" size={18} />
          </button>
          <button className="icon-btn" disabled={!hist.current.future.length} style={{ opacity: hist.current.future.length ? 1 : 0.4 }} onClick={redo} aria-label="تکرار عمل">
            <Icon name="redo" size={18} />
          </button>
          <button className={cn("icon-btn", currentNode && "active")} onClick={gotoCurrent} aria-label="جایگاه من">
            <Icon name="target" size={19} />
          </button>
          <button className="icon-btn" onClick={() => setMenu(true)} aria-label="منو">
            <Icon name="more" size={20} stroke={3} />
          </button>
        </div>
        <div className="bg-surface2 mt-2 h-1.5 overflow-hidden rounded-full">
          <div className="bg-grad h-full rounded-full transition-all duration-500" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>

      {/* canvas */}
      <div className={cn("board-canvas relative min-h-0 flex-1", moving && "board-moving", connecting && "board-connecting")} dir="ltr">
        <ReactFlow<StepNode, FlowEdge>
          nodes={displayNodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={handleNodesChange}
          onEdgesChange={(c) => {
            onEdgesChange(c);
            if (c.some((x) => x.type === "remove" || x.type === "add")) schedule();
          }}
          onConnect={onConnect}
          onConnectStart={() => setConnecting(true)}
          onConnectEnd={() => setConnecting(false)}
          onReconnectStart={() => snapshot()}
          onReconnect={(oldEdge, c) => {
            setEdges((es) => reconnectEdge(oldEdge, c, es));
            schedule();
          }}
          isValidConnection={isValidConnection}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={32}
          snapToGrid={false}
          panOnDrag
          panOnScroll
          zoomOnScroll={false}
          zoomOnPinch
          onlyRenderVisibleElements={nodes.length > 150}
          snapGrid={[20, 20]}
          minZoom={0.15}
          maxZoom={2.5}
          defaultViewport={board.viewport}
          fitView={!board.viewport}
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
          nodesDraggable={!locked}
          nodesConnectable={!locked}
          edgesReconnectable={!locked}
          selectNodesOnDrag={false}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          onNodeDragStart={() => { snapshot(); setMoving(true); }}
          onNodeDragStop={(_, node, dragged) => {
            setMoving(false);
            if (settings.snapGrid) {
              const ids = new Set((dragged.length ? dragged : [node]).map((n) => n.id));
              setNodes((ns) => ns.map((n) => ids.has(n.id) ? { ...n, position: snapPos(n.position) } : n));
              schedule();
            }
          }}
          onMoveStart={() => setMoving(true)}
          onNodeClick={(_, n) => {
            if (children.has(n.id)) openChild(n.id);
          }}
          onNodeDoubleClick={(_, n) => setOpenId(n.id)}
          onMoveEnd={(_, v) => {
            setMoving(false);
            viewportRef.current = v;
            schedule();
          }}
          proOptions={{ hideAttribution: true }}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        >
          {settings.showGrid && <Background variant={BackgroundVariant.Dots} gap={22} size={1.8} color="rgba(140,145,200,0.35)" />}
          <Controls position="top-left" showInteractive={false} showFitView={false} />
          {settings.showMinimap && (
            <MiniMap position="top-right" pannable zoomable nodeColor={(n) => (n.data as StepData).color} style={{ width: 120, height: 80 }} />
          )}
        </ReactFlow>

        {nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-10 text-center" dir="rtl">
            <div>
              <div className="mb-2 text-5xl">🗺️</div>
              <div className="font-extrabold">بوم خالی است</div>
              <div className="text-muted mt-1 text-sm">با دکمه «+» اولین مرحله را بساز</div>
            </div>
          </div>
        )}

        {/* bottom overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-2 p-3" dir="rtl">
          {selNode && colors && (
            <div className="bg-bg2/95 border-line pointer-events-auto rounded-2xl border p-3 shadow-xl backdrop-blur">
              <ColorDots value={selNode.data.color} onChange={(c) => updateData(selNode.id, { color: c })} colors={PALETTE} size={32} />
            </div>
          )}

          {selNode && (
            <div className="bg-bg2/95 border-line no-scrollbar pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-2xl border p-1.5 shadow-xl backdrop-blur">
              {actionBtn("edit", "باز کردن", () => setOpenId(selNode.id), { primary: true })}
              {actionBtn("flag", selNode.data.current ? "حذف موقعیت" : "اینجا هستم", () => {
                updateData(selNode.id, { current: !selNode.data.current });
                if (settings.haptics) vibrate(20);
              }, { active: selNode.data.current })}
              {actionBtn("plus", "مرحله بعد", () => addNode("step", selNode))}
              {actionBtn("route", children.has(selNode.id) ? "رودمپ داخلی" : "ساخت رودمپ", () => openChild(selNode.id, true))}
              {actionBtn("check", STATUS_META[selNode.data.status].label, () => cycleStatus(selNode))}
              {actionBtn("sparkles", "هایلایت", () => updateData(selNode.id, { highlight: !selNode.data.highlight }), { active: selNode.data.highlight })}
              {actionBtn("palette", "رنگ", () => setColors((v) => !v), { active: colors })}
              {actionBtn("bell", "یادآور", () => setRemNode(selNode.id))}
              {actionBtn("copy", "کپی", () => duplicateNode(selNode))}
              {actionBtn("trash", "حذف", async () => {
                if (await confirmDialog(`مرحله «${selNode.data.title}» حذف شود؟`)) deleteNode(selNode.id);
              }, { danger: true })}
            </div>
          )}

          {selEdge && (
            <div className="bg-bg2/95 border-line pointer-events-auto space-y-2.5 rounded-2xl border p-3 shadow-xl backdrop-blur">
              <div className="flex items-center gap-2">
                <input
                  className="input !py-2"
                  placeholder="برچسب خط (مثلاً: بله / خیر)"
                  value={edgeLabel}
                  onChange={(e) => setEdgeLabel(e.target.value)}
                  onBlur={() => {
                    if (edgeLabel !== (typeof selEdge.label === "string" ? selEdge.label : "")) applyLabel(selEdge, edgeLabel);
                  }}
                  dir="auto"
                />
                <button
                  className="icon-btn text-danger"
                  onClick={() => {
                    snapshot();
                    setEdges((es) => es.filter((e) => e.id !== selEdge.id));
                    schedule();
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              </div>
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
                {["#8b8fb5", ...PALETTE.slice(0, 9)].map((c) => (
                  <button
                    key={c}
                    onClick={() => setEdgeColor(selEdge, c)}
                    className={cn("h-7 w-7 shrink-0 rounded-full border-2", selEdge.style?.stroke === c ? "border-white" : "border-transparent")}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
                {(
                  [
                    ["smoothstep", "منحنی"],
                    ["default", "نرم"],
                    ["step", "پله‌ای"],
                    ["straight", "مستقیم"],
                  ] as const
                ).map(([t, l]) => (
                  <button key={t} className={cn("chip", selEdge.type === t && "active")} onClick={() => patchEdge(selEdge.id, (x) => ({ ...x, type: t }))}>
                    {l}
                  </button>
                ))}
                <button className={cn("chip", !!selEdge.style?.strokeDasharray && "active")} onClick={() => patchEdge(selEdge.id, (x) => ({ ...x, style: { ...x.style, strokeDasharray: x.style?.strokeDasharray ? undefined : "8 6" } }))}>
                  خط‌چین
                </button>
                <button className={cn("chip", selEdge.animated && "active")} onClick={() => patchEdge(selEdge.id, (x) => ({ ...x, animated: !x.animated }))}>
                  انیمیشن
                </button>
                <button
                  className={cn("chip", selEdge.markerEnd && "active")}
                  onClick={() =>
                    patchEdge(selEdge.id, (x) => ({
                      ...x,
                      markerEnd: x.markerEnd ? undefined : { type: MarkerType.ArrowClosed, color: typeof x.style?.stroke === "string" ? x.style.stroke : GRAY, width: 18, height: 18 },
                    }))
                  }
                >
                  فلش
                </button>
              </div>
            </div>
          )}

          {!selNode && !selEdge && (
            <div className="flex items-end justify-between">
              <div className="pointer-events-auto flex flex-col items-start gap-2">
                {addMenu && (
                  <div className="bg-bg2/95 border-line pop-in flex flex-col gap-1 rounded-2xl border p-2 shadow-xl backdrop-blur">
                    {(
                      [
                        ["step", "مرحله", "📌"],
                        ["decision", "تصمیم / شرط", "🔀"],
                        ["terminal", "شروع / پایان", "🏁"],
                        ["text", "برچسب متنی", "🏷️"],
                      ] as [NodeShape, string, string][]
                    ).map(([s, l, e]) => (
                      <button key={s} className="hover:bg-surface2 flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-bold" onClick={() => addNode(s)}>
                        <span className="text-lg">{e}</span>
                        {l}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  className="bg-grad flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-[0_12px_28px_-8px_var(--accent)] active:scale-90"
                  onClick={() => setAddMenu((v) => !v)}
                  aria-label="افزودن مرحله"
                >
                  <Icon name={addMenu ? "x" : "plus"} size={26} />
                </button>
              </div>
              <div className="pointer-events-auto flex flex-col gap-2">
                <button className="icon-btn !h-11 !w-11" onClick={() => rf.fitView({ padding: 0.2, duration: 400, maxZoom: 1 })} aria-label="نمایش همه">
                  <Icon name="maximize" size={19} />
                </button>
                <button className={cn("icon-btn !h-11 !w-11", locked && "active")} onClick={() => setLocked((v) => !v)} aria-label="قفل">
                  <Icon name={locked ? "lock" : "unlock"} size={19} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* node details */}
      <NodeSheet
        open={!!openId}
        nodeId={openId}
        boardId={boardId}
        data={nodes.find((n) => n.id === openId)?.data ?? null}
        onPatch={(p) => openId && updateData(openId, p)}
        onDelete={() => openId && deleteNode(openId)}
        onClose={() => setOpenId(null)}
        childBoardId={openId ? children.get(openId)?.id : undefined}
        onRoadmap={() => openId && openChild(openId, true)}
        onOpenNote={(id) => {
          persistNow();
          setOpenId(null);
          push({ name: "note", id });
        }}
      />

      <ReminderSheet
        open={!!remNode}
        onClose={() => setRemNode(null)}
        preset={{ boardId, nodeId: remNode, title: nodes.find((n) => n.id === remNode)?.data.title ?? "", repeat: "once" }}
      />

      <BoardForm open={form} onClose={() => setForm(false)} board={live} />

      {/* menu */}
      <Sheet open={menu} onClose={() => setMenu(false)} title="تنظیمات برد">
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button className="card flex items-center gap-2.5 p-3.5" onClick={() => { setMenu(false); setSearch(true); }}>
              <Icon name="search" size={20} className="text-accent" /> <span className="text-sm font-bold">جستجوی مرحله</span>
            </button>
            <button className="card flex items-center gap-2.5 p-3.5" onClick={runLayout}>
              <Icon name="layout" size={20} className="text-accent" /> <span className="text-sm font-bold">مرتب‌سازی خودکار</span>
            </button>
            <button className="card flex items-center gap-2.5 p-3.5" onClick={() => { setMenu(false); setForm(true); }}>
              <Icon name="edit" size={20} className="text-accent" /> <span className="text-sm font-bold">نام، آیکون و دسته</span>
            </button>
            <button className="card flex items-center gap-2.5 p-3.5" onClick={() => { setMenu(false); gotoCurrent(); }}>
              <Icon name="target" size={20} className="text-accent" /> <span className="text-sm font-bold">برو به جایگاه من</span>
            </button>
          </div>

          <div className="card divide-line divide-y">
            {(
              [
                ["شبکه نقطه‌ای پس‌زمینه", "showGrid"],
                ["چسبیدن به شبکه هنگام جابه‌جایی", "snapGrid"],
                ["نقشه کوچک (Minimap)", "showMinimap"],
              ] as const
            ).map(([l, k]) => (
              <button key={k} className="flex w-full items-center justify-between p-3.5 text-sm font-bold" onClick={() => setSettings({ [k]: !settings[k] })}>
                {l}
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs", settings[k] ? "bg-grad text-white" : "bg-surface2 text-muted")}>{settings[k] ? "روشن" : "خاموش"}</span>
              </button>
            ))}
          </div>

          <div>
            <label className="label">نوع خط اتصال پیش‌فرض</label>
            <Segmented
              value={settings.edgeType}
              onChange={(v) => setSettings({ edgeType: v })}
              options={[
                { value: "smoothstep", label: "منحنی" },
                { value: "default", label: "نرم" },
                { value: "step", label: "پله‌ای" },
                { value: "straight", label: "مستقیم" },
              ]}
            />
            <button
              className="btn mt-2 w-full"
              onClick={() => {
                snapshot();
                setEdges((es) => es.map((e) => ({ ...e, type: settings.edgeType })));
                schedule();
                toast("روی همه خطوط اعمال شد");
              }}
            >
              اعمال روی همه خطوط
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              className="btn"
              onClick={() => {
                persistNow();
                duplicateBoard(boardId);
                toast("کپی ساخته شد");
                setMenu(false);
              }}
            >
              <Icon name="copy" size={18} /> کپی رود‌مپ
            </button>
            <button
              className="btn btn-danger"
              onClick={async () => {
                if (await confirmDialog("کل این رود‌مپ و یادآورهایش حذف شود؟")) {
                  dirty.current = false;
                  removeBoard(boardId);
                  setMenu(false);
                  onBack();
                }
              }}
            >
              <Icon name="trash" size={18} /> حذف رود‌مپ
            </button>
          </div>
        </div>
      </Sheet>

      {/* search */}
      <Sheet open={search} onClose={() => setSearch(false)} title="جستجوی مرحله" full>
        <input className="input mb-3" placeholder="نام مرحله..." value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <div className="space-y-2">
          {searchResults.map((n) => (
            <button
              key={n.id}
              className="card flex w-full items-center gap-3 p-3 text-right"
              onClick={() => {
                setSearch(false);
                setTimeout(() => gotoNode(n.id), 150);
              }}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl text-xl" style={{ background: `color-mix(in srgb, ${n.data.color} 25%, transparent)` }}>
                {n.data.emoji}
              </span>
              <div className="flex-1">
                <div className="text-sm font-bold">{n.data.title}</div>
                <div className="text-xs" style={{ color: STATUS_META[n.data.status].color }}>
                  {STATUS_META[n.data.status].label}
                </div>
              </div>
              {n.data.current && <span className="text-lg">📍</span>}
            </button>
          ))}
          {searchResults.length === 0 && <div className="text-muted py-8 text-center text-sm">چیزی پیدا نشد</div>}
        </div>
      </Sheet>
    </div>
    </NodeActions.Provider>
  );
}

export default function BoardEditor({ boardId, focusNode, onBack }: { boardId: string; focusNode?: string; onBack: () => void }) {
  const board = useApp((s) => s.boards.find((b) => b.id === boardId));
  const initial = useRef<Board | null>(null);
  if (board && !initial.current) initial.current = board;
  if (!initial.current) {
    return (
      <div className="flex h-full items-center justify-center">
        <button className="btn" onClick={onBack}>
          رود‌مپ پیدا نشد؛ بازگشت
        </button>
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <Canvas key={boardId} board={initial.current} focusNode={focusNode} onBack={onBack} />
    </ReactFlowProvider>
  );
}
