import type { FlowEdge, StepNode } from "./types";

/** Simple layered (top → bottom) layout, cycle-safe. */
export function autoLayout(nodes: StepNode[], edges: FlowEdge[]): StepNode[] {
  if (!nodes.length) return nodes;
  const ids = new Set(nodes.map((n) => n.id));
  const es = edges.filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target);
  const level: Record<string, number> = {};
  nodes.forEach((n) => (level[n.id] = 0));
  for (let i = 0; i < nodes.length; i++) {
    let changed = false;
    for (const e of es) {
      if (level[e.target] < level[e.source] + 1 && level[e.source] + 1 < nodes.length) {
        level[e.target] = level[e.source] + 1;
        changed = true;
      }
    }
    if (!changed) break;
  }
  const layers: Record<number, StepNode[]> = {};
  nodes.forEach((n) => (layers[level[n.id]] ||= []).push(n));
  const order: Record<string, number> = {};
  const keys = Object.keys(layers).map(Number).sort((a, b) => a - b);
  keys.forEach((k) => {
    const layer = layers[k];
    if (k > 0) {
      const avg = (n: StepNode) => {
        const ps = es.filter((e) => e.target === n.id).map((e) => order[e.source]).filter((v) => v !== undefined);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : n.position.x / 280;
      };
      layer.sort((a, b) => avg(a) - avg(b));
    } else layer.sort((a, b) => a.position.x - b.position.x);
    layer.forEach((n, i) => (order[n.id] = i - (layer.length - 1) / 2));
  });
  return nodes.map((n) => ({
    ...n,
    position: { x: Math.round(order[n.id] * 290), y: level[n.id] * 170 },
  }));
}
