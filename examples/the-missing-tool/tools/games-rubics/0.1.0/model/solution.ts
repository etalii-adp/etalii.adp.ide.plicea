/* The solution of a cube, layer by layer as people learn it: seven stages in three phases, and every step of it. */
import { type Cube, isSolved } from './cube';
import { faultOf } from './pieces';
import { whiteCorners, whiteCross } from './solver/first-layer';
import { yellowCorners, yellowCross, yellowEdges, yellowTurned } from './solver/last-layer';
import { middleEdges } from './solver/middle-layer';
import { type Phase, type Step, turnsIn, Walk } from './solver/walk';

export interface Stage {
  readonly phase: Phase;
  readonly name: string;
  readonly goal: string;
}
export const PHASES: ReadonlyArray<{ readonly phase: Phase; readonly name: string }> = [
  { phase: 'first', name: 'First layer' },
  { phase: 'middle', name: 'Middle layer' },
  { phase: 'last', name: 'Last layer' },
];
export const STAGES: readonly Stage[] = [
  { phase: 'first', name: 'White cross', goal: 'The four white edges, each beside its own color.' },
  { phase: 'first', name: 'White corners', goal: 'Turn the cube over, and make the white layer whole.' },
  { phase: 'middle', name: 'Middle edges', goal: 'The four edges between the first and the last layer.' },
  { phase: 'last', name: 'Yellow cross', goal: 'The yellow edges look up.' },
  { phase: 'last', name: 'Yellow edges', goal: 'The cross fits the colors of the sides.' },
  { phase: 'last', name: 'Corners in place', goal: 'Each yellow corner in its own place, whichever way round.' },
  { phase: 'last', name: 'Corners turned', goal: 'Yellow up everywhere: the cube is solved.' },
];
export interface Solution {
  readonly steps: readonly Step[];
  /** Every turn of it in one row. */
  readonly turns: readonly string[];
  /** The place in that row where each step begins. */
  readonly begins: readonly number[];
  /** Why there is none, where the cube is no real one. */
  readonly fault?: string;
}
const WAYS = [whiteCross, whiteCorners, middleEdges, yellowCross, yellowEdges, yellowCorners, yellowTurned];

function worked(cube: Cube): Solution {
  const fault = faultOf(cube);
  if (fault || isSolved(cube)) {
    return { steps: [], turns: [], begins: [], ...(fault ? { fault } : {}) };
  }
  const walk = new Walk(cube);
  WAYS.forEach(way => {
    way(walk);
  });
  const begins: number[] = [];
  const turns: string[] = [];
  for (const step of walk.steps) {
    begins.push(turns.length);
    turns.push(...turnsIn(step));
  }
  return { steps: walk.steps, turns, begins };
}
const known = new Map<string, Solution>();
/** The solution of a cube; that of a cube that was asked before is kept, as every turn of the page asks it again. */
export function solve(cube: Cube): Solution {
  const key = cube.join('');
  const had = known.get(key);
  if (had) {
    return had;
  }
  if (known.size > 200) {
    known.clear();
  }
  const made = worked(cube);
  known.set(key, made);
  return made;
}
/** The step a turn of the solution is of, by how many were made before it. */
export const stepAt = (solution: Solution, made: number): number =>
  Math.max(0, solution.begins.filter(begin => begin <= Math.min(made, solution.turns.length - 1)).length - 1);
