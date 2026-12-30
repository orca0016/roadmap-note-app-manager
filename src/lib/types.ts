import type { Edge, Node } from "@xyflow/react";

export type NodeStatus = "todo" | "doing" | "done" | "blocked";
export type NodeShape = "step" | "decision" | "terminal" | "text";

export type StepData = {
  title: string;
  emoji: string;
  color: string;
  status: NodeStatus;
  shape: NodeShape;
  content: string; // HTML from the rich-text editor
  current?: boolean; // "I'm here"
  highlight?: boolean; // glow
  // derived (not persisted semantics, recalculated on render)
  hasReminder?: boolean;
  childBoardId?: string;
  childProgress?: number;
  [key: string]: unknown;
};

export type StepNode = Node<StepData>;
export type FlowEdge = Edge;

export interface Board {
  id: string;
  name: string;
  emoji: string;
  color: string;
  categoryId: string | null;
  parentBoardId?: string | null;
  parentNodeId?: string | null;
  nodes: StepNode[];
  edges: FlowEdge[];
  viewport?: { x: number; y: number; zoom: number };
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  order: number;
}

export interface Notebook {
  id: string;
  name: string;
  emoji: string;
  color: string;
  createdAt: number;
}

export interface Note {
  id: string;
  title: string;
  html: string;
  notebookId: string | null;
  boardId: string | null;
  nodeId: string | null;
  pinned: boolean;
  color: string | null;
  createdAt: number;
  updatedAt: number;
}

export type RepeatKind = "once" | "daily" | "weekly";

export interface Reminder {
  id: string;
  numId: number;
  title: string;
  body: string;
  time: string; // HH:MM
  date: string; // YYYY-MM-DD (for once)
  repeat: RepeatKind;
  days: number[]; // 0 = Sunday ... 6 = Saturday
  enabled: boolean;
  boardId: string | null;
  nodeId: string | null;
  noteId: string | null;
  createdAt: number;
}

export type ThemeMode = "dark" | "light" | "system";

export interface Settings {
  theme: ThemeMode;
  accent: string;
  amoled: boolean;
  fontScale: number;
  editorDir: "rtl" | "ltr";
  edgeType: "smoothstep" | "default" | "straight" | "step";
  snapGrid: boolean;
  showMinimap: boolean;
  showGrid: boolean;
  haptics: boolean;
  counter: number;
  onboarded: boolean;
  bubbleEnabled: boolean;
  bubbleDock: "half" | "full";
}

export const defaultSettings: Settings = {
  theme: "dark",
  accent: "violet",
  amoled: false,
  fontScale: 1,
  editorDir: "rtl",
  edgeType: "smoothstep",
  snapGrid: true,
  showMinimap: false,
  showGrid: true,
  haptics: true,
  counter: 100,
  onboarded: false,
  bubbleEnabled: false,
  bubbleDock: "half",
};

export interface FocusSession {
  startedAt: number;
  endsAt: number;
  minutes: number;
  label: string;
  boardId?: string | null;
  nodeId?: string | null;
}

export const ACCENTS: Record<string, { name: string; a: string; b: string }> = {
  violet: { name: "بنفش", a: "#7c5cff", b: "#4f8bff" },
  ocean: { name: "اقیانوس", a: "#2f8cff", b: "#22d3ee" },
  emerald: { name: "زمرد", a: "#10b981", b: "#34d399" },
  sunset: { name: "غروب", a: "#ff7a59", b: "#ffb347" },
  rose: { name: "رز", a: "#ec4899", b: "#f472b6" },
  gold: { name: "طلایی", a: "#f59e0b", b: "#fcd34d" },
};

export const PALETTE = [
  "#7c5cff",
  "#3b82f6",
  "#06b6d4",
  "#22c55e",
  "#a3e635",
  "#f59e0b",
  "#f97316",
  "#ef4444",
  "#ec4899",
  "#64748b",
];

export const STATUS_META: Record<NodeStatus, { label: string; color: string; icon: string }> = {
  todo: { label: "شروع نشده", color: "#8b8fb5", icon: "○" },
  doing: { label: "در حال انجام", color: "#f59e0b", icon: "◔" },
  done: { label: "انجام شد", color: "#22c55e", icon: "✓" },
  blocked: { label: "متوقف", color: "#ef4444", icon: "!" },
};
