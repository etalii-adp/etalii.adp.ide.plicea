/* What the stages of the solution are made with: a cube that is turned as they go, and the steps that they write down. */
import { type Cube, turned } from '../cube';
import { isWhole, turnBy } from '../turns';

export type Phase = 'first' | 'middle' | 'last';
export interface Part {
  /** hold turns the whole cube, set brings a piece above its place, and does is the algorithm itself. */
  readonly what: 'hold' | 'set' | 'does';
  readonly turns: readonly string[];
  /** What the algorithm is called, and how often it is done. */
  readonly name?: string;
  readonly times?: number;
}
export interface Step {
  /** The place of its stage among the seven, from 0. */
  readonly stage: number;
  readonly title: string;
  /** What the cube looks like now, by which a person knows what to do. */
  readonly seen: string;
  /** Why these turns do it. */
  readonly why: string;
  readonly parts: readonly Part[];
  /** The pieces it is about. */
  readonly pieces: readonly string[];
}
export const turnsIn = (step: Step): readonly string[] => step.parts.flatMap(part => part.turns);
export const words = (text: string): string[] => text.split(' ').filter(Boolean);

/** A cube on its way to being solved. */
export class Walk {
  cube: Cube;
  readonly steps: Step[] = [];

  constructor(cube: Cube) {
    this.cube = cube;
  }
  add(step: Step): void {
    const parts = step.parts.filter(part => part.turns.length);
    this.steps.push({ ...step, parts });
    this.cube = turned(this.cube, parts.flatMap(part => part.turns));
  }
}
/** The whole cube turned about, and the upper face turned, by quarters; nothing for none. */
export const hold = (quarters: number): Part => ({ what: 'hold', turns: words(turnBy('y', quarters) ?? '') });
export const set = (quarters: number): Part => ({ what: 'set', turns: words(turnBy('U', quarters) ?? '') });
export const does = (name: string, turns: string, times = 1): Part => ({
  what: 'does',
  name,
  times,
  turns: Array.from({ length: times }, () => words(turns)).flat(),
});
/** How many turns a person makes of some, where the whole cube turned over is none. */
export const madeOf = (turns: readonly string[]): number => turns.filter(one => !isWhole(one)).length;
