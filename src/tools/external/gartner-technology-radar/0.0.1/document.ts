/* Diagram of a technology radar: the trends on the curve of a Gartner hype cycle, by how far along it they are (0 to
   100), and how long each has to go to the plateau */

import type { Noted } from '../../../../core/platform/notes/notes';

export type Plateau = 'under 2 years' | '2 to 5 years' | '5 to 10 years' | 'over 10 years' | 'obsolete before';
export interface HypeTrend {
  /* the id Link gives it, where it is linked with an item of another document */
  id?: string;
  name: string;
  at: number;
  plateau: Plateau;
  note?: string | undefined;
  link?: string | undefined;
}
export interface HypeCycleDocument extends Noted {
  trends: HypeTrend[];
}
