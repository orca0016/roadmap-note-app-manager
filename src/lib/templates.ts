import { MarkerType } from "@xyflow/react";
import type { FlowEdge, StepData, StepNode } from "./types";

const GRAY = "#8b8fb5";

export const mkNode = (
  id: string,
  title: string,
  emoji: string,
  x: number,
  y: number,
  o: Partial<StepData> = {}
): StepNode => ({
  id,
  type: "step",
  position: { x, y },
  data: { title, emoji, color: "#7c5cff", status: "todo", shape: "step", content: "", ...o },
});

export const mkEdge = (
  a: string,
  b: string,
  type = "smoothstep",
  sh = "b",
  th = "t",
  label?: string
): FlowEdge => ({
  id: `e-${a}-${b}-${Math.random().toString(36).slice(2, 6)}`,
  source: a,
  target: b,
  sourceHandle: sh,
  targetHandle: th,
  type,
  label,
  markerEnd: { type: MarkerType.ArrowClosed, color: GRAY, width: 18, height: 18 },
  style: { stroke: GRAY, strokeWidth: 2 },
});

const tasks = (items: string[], doneCount = 0) =>
  `<ul data-type="taskList">${items
    .map(
      (t, i) =>
        `<li data-type="taskItem" data-checked="${i < doneCount}"><label><input type="checkbox"${
          i < doneCount ? " checked" : ""
        }><span></span></label><div><p>${t}</p></div></li>`
    )
    .join("")}</ul>`;

const h = (t: string) => `<h3>${t}</h3>`;
const p = (t: string) => `<p>${t}</p>`;

export interface TemplateDef {
  id: string;
  name: string;
  emoji: string;
  color: string;
  desc: string;
  build: () => { nodes: StepNode[]; edges: FlowEdge[] };
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: "blank",
    name: "بوم خالی",
    emoji: "✨",
    color: "#7c5cff",
    desc: "از صفر شروع کن",
    build: () => ({
      nodes: [mkNode("n1", "شروع", "🚀", 0, 0, { shape: "terminal", color: "#22c55e", current: true, status: "doing" })],
      edges: [],
    }),
  },
  {
    id: "frontend",
    name: "مسیر فرانت‌اند",
    emoji: "💻",
    color: "#3b82f6",
    desc: "از HTML تا انتشار پروژه",
    build: () => {
      const nodes = [
        mkNode("a", "شروع", "🚀", 240, 0, { shape: "terminal", color: "#22c55e", status: "done" }),
        mkNode("b", "HTML و CSS", "🎨", 240, 150, {
          color: "#f97316",
          status: "done",
          content: h("سرفصل‌ها") + tasks(["تگ‌های معنایی", "Flexbox و Grid", "ریسپانسیو"], 3),
        }),
        mkNode("c", "جاوااسکریپت", "⚡", 240, 300, {
          color: "#f59e0b",
          status: "doing",
          current: true,
          content:
            h("سرفصل‌ها") +
            tasks(["متغیر و تابع", "آرایه و آبجکت", "Async / Promise", "DOM"], 2) +
            p("نکته: هر مبحث را با یک مینی‌پروژه تمرین کن."),
        }),
        mkNode("d", "Git و گیت‌هاب", "🌿", 0, 470, { color: "#22c55e" }),
        mkNode("e", "ری‌اکت", "⚛️", 480, 470, { color: "#06b6d4", content: tasks(["کامپوننت‌ها", "Hooks", "State management"]) }),
        mkNode("f", "نکست‌جی‌اس", "▲", 480, 620, { color: "#64748b" }),
        mkNode("g", "پروژه نهایی", "🏆", 240, 780, { shape: "terminal", color: "#ec4899" }),
      ];
      const edges = [
        mkEdge("a", "b"),
        mkEdge("b", "c"),
        mkEdge("c", "d"),
        mkEdge("c", "e"),
        mkEdge("e", "f"),
        mkEdge("d", "g"),
        mkEdge("f", "g"),
      ];
      return { nodes, edges };
    },
  },
  {
    id: "python",
    name: "یادگیری پایتون",
    emoji: "🐍",
    color: "#22c55e",
    desc: "مسیر مبتدی تا پروژه",
    build: () => {
      const nodes = [
        mkNode("a", "مبانی زبان", "📘", 0, 0, { color: "#3b82f6", current: true, status: "doing", content: tasks(["متغیرها", "شرط و حلقه", "تابع"], 1) }),
        mkNode("b", "ساختار داده", "🧱", 0, 150, { color: "#06b6d4" }),
        mkNode("c", "آیا پروژه کوچک ساخته‌ای؟", "🤔", 0, 300, { shape: "decision", color: "#f59e0b" }),
        mkNode("d", "تمرین بیشتر", "🔁", -280, 300, { color: "#64748b" }),
        mkNode("e", "OOP و ماژول‌ها", "🧩", 0, 470, { color: "#7c5cff" }),
        mkNode("f", "وب یا دیتا ساینس", "🌐", 0, 620, { color: "#ec4899", shape: "terminal" }),
      ];
      const edges = [
        mkEdge("a", "b"),
        mkEdge("b", "c"),
        mkEdge("c", "e", "smoothstep", "b", "t", "بله"),
        mkEdge("c", "d", "smoothstep", "l", "r", "نه"),
        mkEdge("d", "b", "smoothstep", "t", "l"),
        mkEdge("e", "f"),
      ];
      return { nodes, edges };
    },
  },
  {
    id: "life",
    name: "روتین سالم",
    emoji: "🌱",
    color: "#10b981",
    desc: "برنامه روزانه لایف‌استایل",
    build: () => {
      const nodes = [
        mkNode("a", "بیدار شدن زود", "⏰", 0, 0, { shape: "terminal", color: "#f59e0b", status: "done" }),
        mkNode("b", "ورزش ۳۰ دقیقه", "🏃", 0, 140, { color: "#22c55e", status: "done" }),
        mkNode("c", "کار عمیق", "🎯", 0, 280, { color: "#7c5cff", status: "doing", current: true, highlight: true, content: tasks(["۲ جلسه تمرکز ۵۰ دقیقه‌ای", "بدون گوشی"], 1) }),
        mkNode("d", "یادگیری برنامه‌نویسی", "📚", -270, 420, { color: "#3b82f6" }),
        mkNode("e", "پروژه شخصی", "🛠️", 270, 420, { color: "#06b6d4" }),
        mkNode("f", "مرور و ثبت روز", "📝", 0, 560, { shape: "terminal", color: "#ec4899" }),
      ];
      const edges = [mkEdge("a", "b"), mkEdge("b", "c"), mkEdge("c", "d"), mkEdge("c", "e"), mkEdge("d", "f"), mkEdge("e", "f")];
      return { nodes, edges };
    },
  },
];
