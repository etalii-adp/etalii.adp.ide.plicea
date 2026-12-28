/* What Rubics Cube solver keeps of an item: how the cube was at the start, how it was scrambled, the turns made by hand,
   and how many turns of the solution were made. Where the pieces are now follows from these, so it is not kept beside
   them: the two could then disagree. */
export interface Net {
  up: string;
  right: string;
  front: string;
  down: string;
  left: string;
  back: string;
}
export interface ToolDocument {
  /** The word solved, or the six faces of a cube that was copied from a real one. */
  start: 'solved' | Net;
  scramble: string;
  turns: string;
  /** How many turns of the solution, which begins after the turns, were made. */
  solution: number;
}

export const emptyDocument = (): ToolDocument => ({ start: 'solved', scramble: '', turns: '', solution: 0 });

export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' && value !== null && 'start' in value;
