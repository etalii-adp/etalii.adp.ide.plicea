/* A chart of values over time: where its lines run, what its scale says, and what is under the pointer. One scale for
   all of its lines, from nothing where the values are not all far from it. */
import { useState } from 'preact/hooks';
import type { Point } from '../../format/ports';

export interface Series {
  readonly name: string;
  /** which of the colours of the page (view.css) it has: a line keeps its colour whichever others show */
  readonly tone: 'first' | 'second';
  readonly points: readonly Point[];
}
/** How wide and high the drawing is; it is stretched to the room it gets. */
export const WIDE = 1000;
export const HIGH = 100;
export interface Laid {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  readonly paths: readonly string[];
}
/* a number a scale ends at: a round one, not far above the most there is */
function niceOver(number: number): number {
  const power = 10 ** Math.floor(Math.log10(number));
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8].find(one => one * power >= number) ?? 10) * power;
}
/** Where the lines of a chart run; undefined where there is no line to draw yet. */
export function laidOut(series: readonly Series[]): Laid | undefined {
  const all = series.flatMap(one => one.points);
  if (!series.some(one => one.points.length > 1)) {
    return undefined;
  }
  const from = Math.min(...all.map(one => one.at));
  const to = Math.max(...all.map(one => one.at));
  const least = Math.min(...all.map(one => one.value));
  const most = Math.max(...all.map(one => one.value));
  /* values that lie close together far from nothing, as a temperature, are drawn between their own ends */
  const isFar = least > 0 && most - least < least / 2 && most !== least;
  const room = niceOver(most - least || Math.abs(most) || 1);
  const low = isFar ? Math.floor(least / room) * room : Math.min(0, least < 0 ? -niceOver(-least) : 0);
  const high = isFar ? Math.ceil(most / room) * room : most > 0 ? niceOver(most) : 1;
  const x = (at: number): number => ((at - from) / (to - from || 1)) * WIDE;
  const y = (value: number): number => HIGH - ((value - low) / (high - low || 1)) * HIGH;
  return {
    from,
    to,
    low,
    high,
    paths: series.map(one =>
      one.points.map((point, at) => `${at ? 'L' : 'M'}${x(point.at).toFixed(1)} ${y(point.value).toFixed(2)}`).join(''),
    ),
  };
}
const nearest = (points: readonly Point[], at: number): Point | undefined =>
  points.reduce<Point | undefined>(
    (best, one) => (!best || Math.abs(one.at - at) < Math.abs(best.at - at) ? one : best),
    undefined,
  );
/** What is under the pointer: the moment nearest to it, and what each line is there. */
export function usePointed(
  series: readonly Series[],
  laid: Laid | undefined,
): {
  pointed:
    | { at: number; left: number; values: Array<{ name: string; tone: 'first' | 'second'; value: number | undefined }> }
    | undefined;
  move: (event: { clientX: number; currentTarget: Element }) => void;
  leave: () => void;
} {
  const [share, setShare] = useState<number | undefined>();
  const at =
    laid && share !== undefined
      ? nearest(
          series.flatMap(one => one.points),
          laid.from + share * (laid.to - laid.from),
        )?.at
      : undefined;
  return {
    pointed:
      laid && at !== undefined
        ? {
            at,
            left: ((at - laid.from) / (laid.to - laid.from || 1)) * 100,
            values: series.map(one => ({ name: one.name, tone: one.tone, value: nearest(one.points, at)?.value })),
          }
        : undefined,
    move: (event: { clientX: number; currentTarget: Element }) => {
      const box = event.currentTarget.getBoundingClientRect();
      setShare(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)));
    },
    leave: () => {
      setShare(undefined);
    },
  };
}
/** How long ago a chart begins, in a few letters. */
export function agoSaid(laid: Laid): string {
  const seconds = Math.round((laid.to - laid.from) / 1000);
  return seconds < 90 ? `${seconds} s ago` : `${Math.round(seconds / 60)} min ago`;
}
