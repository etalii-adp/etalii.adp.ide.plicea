/* The document of a values compass: the values somebody weighs, and what was answered for each two of them. A value may
   say what living by it looks like: a virtue lies between too little and too much of it, in a situation (Aristotle's
   golden mean). Where a value stands is never kept: it is worked out from the comparisons (format/standing.ts). */

import type { Noted } from '../../../../core/platform/notes/notes';

/** How much more the one matters than the other; `equal` for as much, `skipped` for not answered yet. */
export type CompassVerdict = 'much' | 'more' | 'equal' | 'skipped';
/** What a comparison asks: which of the two, or also by how much. */
export type CompassScale = 'choice' | 'degrees';

/** Something that matters to somebody. The order of the values is their order round the compass. */
export interface CompassValue {
  id: string;
  name: string;
  description?: string;
  /* what there is where there is too little of it, and where there is too much */
  lacking?: string;
  excess?: string;
  /* the situation in which it is lived by, and an example of that */
  situation?: string;
  example?: string;
}
/** What was answered for two values: `to` matters more than `from`, by as much as `by` says. */
export interface CompassComparison {
  id: string;
  from: string;
  to: string;
  by: CompassVerdict;
  because?: string;
}
export interface CompassDocument extends Noted {
  scale: CompassScale;
  /* how many of the most valued are thought through as virtues */
  reflect: number;
  values: CompassValue[];
  comparisons: CompassComparison[];
}
