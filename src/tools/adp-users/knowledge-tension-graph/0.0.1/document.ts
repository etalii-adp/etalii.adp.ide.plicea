/* The document of a tension graph: the values a question is about, each set somewhere between a low and a high end; the
   parties that have a stake in them, and the needs of the situation itself, which nobody speaks for; what each party
   wishes of a value, with the room it gives and why; and the influences by which one value follows from others. Kept
   attempts are settings somebody tried, each as it was set, so that two can be compared by who they leave out. Who is
   satisfied is never kept: it is worked out from the wishes and the settings (format/tension.ts). */

import type { Noted } from '../../../../core/platform/notes/notes';

/** How sure it is that one value influences another. */
export type TensionCertainty = 'known' | 'likely' | 'guess';

/** A value the question is about, from 0 (its low end) to 100 (its high end). The order of the values is their order
    round the wheel. */
export interface TensionValue {
  id: string;
  name: string;
  /* what its two ends are called */
  low: string;
  high: string;
  /* where it is set; a value that follows from others is worked out, and this is where it was before it did */
  at: number;
  /* whether somebody decided it, so that it holds while the wishes pull on it */
  decided?: boolean;
}
/** Somebody with a stake in the question, or a need of the situation. */
export interface TensionParty {
  id: string;
  name: string;
  need?: boolean;
}
/** What a party wishes of a value: it can live with every setting that is no further from wants than room. */
export interface TensionWish {
  id: string;
  party: string;
  value: string;
  wants: number;
  room: number;
  /* how much it matters to the party, from 1 to 5 */
  strength: number;
  because?: string;
}
/** That a value follows from another: effect is how much of a change of the one shows in the other, in percent, below
    0 where more of the one is less of the other. */
export interface TensionInfluence {
  id: string;
  from: string;
  to: string;
  effect: number;
  certainty: TensionCertainty;
  /* who says so */
  claimed?: string;
}
/** An attempt that was kept: a name and how the values were set. */
export interface TensionAttempt {
  id: string;
  name: string;
  settings: TensionSetting[];
}
export interface TensionSetting {
  value: string;
  at: number;
}
export interface TensionDocument extends Noted {
  values: TensionValue[];
  parties: TensionParty[];
  wishes: TensionWish[];
  influences: TensionInfluence[];
  attempts: TensionAttempt[];
}
