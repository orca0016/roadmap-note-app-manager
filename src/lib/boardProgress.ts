import type { Board } from "./types";

export function childBoardFor(boards: Board[], boardId: string, nodeId: string) {
  return boards.find(b => b.parentBoardId === boardId && b.parentNodeId === nodeId);
}

export function isNestedBoard(board: Board, boards: Board[]) {
  return !!board.parentBoardId && !!board.parentNodeId &&
    boards.some(b => b.id === board.parentBoardId && b.nodes.some(n => n.id === board.parentNodeId));
}

/** Each step contributes equally. A step with a sub-roadmap contributes its completion fraction. */
export function boardProgress(board: Board, boards: Board[], ancestors = new Set<string>()): number {
  if (ancestors.has(board.id)) return 0;
  const path = new Set(ancestors); path.add(board.id);
  const steps = board.nodes.filter(n => n.data.shape !== "text" || childBoardFor(boards, board.id, n.id));
  if (!steps.length) return 0;
  return steps.reduce((sum, n) => {
    const child = childBoardFor(boards, board.id, n.id);
    return sum + (child ? boardProgress(child, boards, path) : n.data.status === "done" ? 1 : 0);
  }, 0) / steps.length;
}
