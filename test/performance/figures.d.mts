/* What figures.mjs offers, for the unit test of it. */
export type Figures = Record<string, number>;
export interface Told {
  is: number;
  from: number;
  to: number;
}
export interface Held {
  place: string;
  ms: number;
}
export interface Script {
  name: string;
  ms: number;
  url: string;
  at: number;
}
export interface Long {
  blocked: number;
  layout: number;
  scripts: Script[];
}
export interface Step {
  name: string;
  rounds: number;
  figures: Record<string, Told>;
  held: Held[];
}
/** the value below which a share of the values lies */
export function share(values: number[], part: number): number;
/** the figures of one step in one round */
export function figuresOf(seen: { inputs: number[]; frames: number[]; long: Long[] }, wait?: number): Figures;
/** the places that held the long frames of a step, the longest first */
export function heldBy(long: Long[], placeOf: (script: Script) => string): Held[];
/** the steps of all rounds as one list */
export function together(rounds: Array<Array<{ name: string; figures: Figures; held: Held[] }>>): Step[];
/** which figures of a step are above what a person starts to notice */
export function above(step: Step): string[];
/** by how much a figure differs from another build's, 0 where that is noise */
export function changed(is: Told, was: Told): number;
/** the report of a run in Markdown */
export function report(run: { about: string; steps: Step[]; against?: { steps: Step[] } }): string;
