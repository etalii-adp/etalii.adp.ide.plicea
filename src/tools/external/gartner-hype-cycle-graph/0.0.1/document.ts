/* Diagram of a Gartner hype cycle graph, as ADP has it: each trend is a bar over time in the phases it goes through, a
   trigger is a moment that set something off, and an influence leads from a trend or a trigger to a trend, by index.
   A time is a month, as "2027-03". */

import type { Noted } from '../../../../core/platform/notes/notes';

export interface HypeGraphTrend {
  /* the id Link gives it, where it is linked with an item of another document */
  id?: string;
  name: string;
  start: string;
  stop: string;
  row: number;
  /* how many of the four phases it shows, from the peak on */
  phases: number;
  /* where the first three phases end; without them the phases are equally long */
  peakEnd?: string | undefined;
  troughEnd?: string | undefined;
  slopeEnd?: string | undefined;
  tags?: string[] | undefined;
  description?: string | undefined;
  link?: string | undefined;
}
export interface HypeGraphTrigger {
  /* the id Link gives it, where it is linked with an item of another document */
  id?: string;
  name: string;
  at: string;
  row: number;
  link?: string | undefined;
}
export interface HypeGraphInfluence {
  /* what it comes from: a trend or a trigger */
  trend?: number | undefined;
  trigger?: number | undefined;
  to: number;
}
export interface HypeGraphDocument extends Noted {
  trends: HypeGraphTrend[];
  triggers: HypeGraphTrigger[];
  influences: HypeGraphInfluence[];
}
