/* The document of a path dependency graph: the steps something went through or could go through, the ways that lead from
   one step to another, each with a door that opened or did not, and what gives the main path its gravity, each from a
   step on. A step without a way to it is where a path begins. Which ways the main path takes is never kept: it is worked
   out from the values (format/route.ts), so that another value can lead it elsewhere. */

import type { Noted } from '../../../../core/platform/notes/notes';

/** What happened at the door of a way. */
export type PathHappened = 'taken' | 'opened' | 'ajar' | 'shut' | 'untried' | 'unknown';

/** Something that happened or could happen: a place on the canvas, by the top left corner of its box. */
export interface PathStep {
  id: string;
  name: string;
  x: number;
  y: number;
  /* when it was, or could be, in a person's own words ("1873", "the 2030s") */
  when?: string;
  note?: string;
  /* an icon of Plicea beside its name */
  icon?: string;
}
/** A way from one step to another. */
export interface PathWay {
  id: string;
  from: string;
  to: string;
  happened: PathHappened;
  /* how strongly it draws, by itself, from 0 to 100 */
  pull: number;
  /* how far it departs from what is there, from 0 (nothing changes) to 100 (everything does) */
  distance: number;
  name?: string;
  note?: string;
  icon?: string;
}
/** Something that holds the path where it is, from a step on. */
export interface PathGravity {
  id: string;
  name: string;
  step: string;
  /* how strongly it holds, from 0 to 100 */
  strength: number;
  x: number;
  y: number;
  note?: string;
  icon?: string;
}
export interface PathDocument extends Noted {
  steps: PathStep[];
  ways: PathWay[];
  gravity: PathGravity[];
}
