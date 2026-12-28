/* What changes a document of Rubics Cube solver: the page and the agent make every change with these, so that both do
   the same. */
import { emptyDocument, type ToolDocument } from '../document';
import { type Cube, cubeOf, isSolved, netOf, SOLVED, turned } from './cube';
import { solve, type Solution } from './solution';
import { turnsOf, written } from './turns';

/** A document as it is read, with what a person left out of the file. */
export const whole = (doc: Partial<ToolDocument>): ToolDocument => ({
  start: doc.start ?? 'solved',
  scramble: doc.scramble ?? '',
  turns: doc.turns ?? '',
  solution: doc.solution ?? 0,
});
export const startOf = (doc: Partial<ToolDocument>): Cube => {
  const { start } = whole(doc);
  return start === 'solved' ? SOLVED : (cubeOf(start) ?? SOLVED);
};
/** What a document comes to: every turn that was made, the cube the solution begins with, and that solution. */
export interface Course {
  readonly start: Cube;
  readonly scramble: readonly string[];
  readonly turns: readonly string[];
  readonly base: Cube;
  readonly solution: Solution;
  /** How many turns of the solution were made. */
  readonly made: number;
  /** Every turn from the start until now. */
  readonly all: readonly string[];
}
export function courseOf(doc: Partial<ToolDocument>): Course {
  const held = whole(doc);
  const start = startOf(held);
  const [scramble, turns] = [turnsOf(held.scramble), turnsOf(held.turns)];
  const base = turned(start, [...scramble, ...turns]);
  const solution = solve(base);
  const made = Math.max(0, Math.min(Math.floor(held.solution), solution.turns.length));
  return { start, scramble, turns, base, solution, made, all: [...scramble, ...turns, ...solution.turns.slice(0, made)] };
}
export const cubeNow = (doc: Partial<ToolDocument>): Cube => {
  const { start, all } = courseOf(doc);
  return turned(start, all);
};

/** Begins again with a solved cube, mixed by some turns. */
export function scrambleWith(doc: ToolDocument, turns: readonly string[]): void {
  Object.assign(doc, emptyDocument(), { scramble: written(turns) });
}
export function reset(doc: ToolDocument): void {
  Object.assign(doc, emptyDocument());
}
/** Turns by hand: what was made of the solution becomes turns as well, and the solution begins anew after them. */
export function turnBy(doc: ToolDocument, turns: readonly string[]): void {
  const { turns: had, solution, made } = courseOf(doc);
  Object.assign(doc, whole(doc), {
    turns: written([...had, ...solution.turns.slice(0, made), ...turns]),
    solution: 0,
  });
}
/** Goes to a place in the solution, by how many of its turns are made. */
export function goTo(doc: ToolDocument, made: number): void {
  const { solution } = courseOf(doc);
  Object.assign(doc, whole(doc), { solution: Math.max(0, Math.min(Math.round(made), solution.turns.length)) });
}
/** Keeps only the first turns of all that were made, as after Stop. */
export function keepFirst(doc: ToolDocument, count: number): void {
  const { scramble, turns } = courseOf(doc);
  const mixed = scramble.slice(0, count);
  const byHand = turns.slice(0, Math.max(0, count - scramble.length));
  Object.assign(doc, whole(doc), {
    scramble: written(mixed),
    turns: written(byHand),
    solution: Math.max(0, count - scramble.length - turns.length),
  });
}
/** Holds the turns that are shown, where a person stopped on the way from one place to another. */
export function settle(doc: ToolDocument, shown: readonly string[]): void {
  const { scramble, turns, solution } = courseOf(doc);
  const begins = (row: readonly string[]): boolean => shown.every((turn, at) => turn === row[at]);
  if (begins([...scramble, ...turns, ...solution.turns])) {
    keepFirst(doc, shown.length);
    return;
  }
  const mixed = scramble.every((turn, at) => turn === shown[at]);
  Object.assign(doc, whole(doc), {
    scramble: written(mixed ? scramble : shown),
    turns: written(mixed ? shown.slice(scramble.length) : []),
    solution: 0,
  });
}
/** Starts with a cube as it is, copied from a real one; a solved one is said in a word. */
export function copyFrom(doc: ToolDocument, cube: Cube): void {
  Object.assign(doc, emptyDocument(), { start: cube.join('') === SOLVED.join('') ? 'solved' : netOf(cube) });
}
/** Gives one sticker another color, on the cube as it is now. */
export function paint(doc: ToolDocument, sticker: number, colour: string): void {
  const cube = [...cubeNow(doc)];
  cube[sticker] = colour;
  copyFrom(doc, cube);
}
export const solvedNow = (doc: Partial<ToolDocument>): boolean => isSolved(cubeNow(doc));
