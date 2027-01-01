/* What the Visualization of a path dependency graph shows of the values: the field of gravity around the main path,
   how wide a way is where it begins and ends, how far it came, and its color, from that of the main path where it
   hardly departs from it to another the further it does. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../../core/client/portal/tool/kit';
import type { PathWay } from '../../document';
import { startsOf, waysOf } from '../../format/route';
import type { PathDrawn } from '../drawn';
import type { Flow } from './layout';
import { along } from './shapes';

/** A place of the field, and how far it reaches there. */
export interface Glowing extends Point {
  readonly reach: number;
}
/* how wide the main path is at least, and how much wider full gravity makes it */
const MAIN = { least: 5, most: 9 } as const;
/* how wide a branch is where it begins, by what becomes of it, and where it ends */
const BRANCH = { opens: [7, 4], ajar: [5, 2], shut: [4, 1] } as const;
/* how far the field reaches without and with full gravity */
const FIELD = { least: 16, most: 125 } as const;

/** The layers of the field, from the outside in: how much of its reach each has. */
export const LAYERS = [1, 0.74, 0.5, 0.3] as const;
/** How wide the main path is where gravity is as strong as this. */
export const widthAt = (gravity: number): number => MAIN.least + (MAIN.most * gravity) / 100;
/** The field of gravity around the main path, place by place. */
export function fieldOf({ doc, result }: PathDrawn, { curves }: Flow): Glowing[] {
  return doc.ways.flatMap((way, at) => {
    const curve = curves[at];
    if (!curve || !result.main.has(way.id)) {
      return [];
    }
    const [from, to] = [result.gravity.get(way.from) ?? 0, result.gravity.get(way.to) ?? 0];
    const parts = 22;
    return along(curve, parts).map((point, place) => ({
      ...point,
      reach: FIELD.least + ((FIELD.most - FIELD.least) * (from + ((to - from) * place) / parts)) / 100,
    }));
  });
}

/** How a way is drawn: its widths, and the share of it that is there. */
export interface Grown {
  readonly widths: readonly [number, number];
  readonly upTo: number;
}
/** How a way is drawn with the values as they are. */
export function grownOf({ result }: PathDrawn, way: DeepReadonly<PathWay>): Grown {
  const now = result.ways.get(way.id);
  const gravity = (step: string): number => result.gravity.get(step) ?? 0;
  if (!now || !result.reached.has(way.from)) {
    return { widths: [0, 0], upTo: 0 };
  }
  if (now.verdict === 'main') {
    return { widths: [widthAt(gravity(way.from)), widthAt(gravity(way.to))], upTo: 1 };
  }
  return {
    widths: BRANCH[now.verdict],
    /* a branch comes as far as its pull carries it against what works against it */
    upTo: now.verdict === 'opens' ? 1 : Math.min(0.95, way.pull / Math.max(1, now.against)),
  };
}
/** How much of the color of the main path every step has, in percent: all on the main path, and behind a branch the
    less the further it departs, and the steps behind that no more than it. */
export function kinshipsOf({ doc, result }: PathDrawn): ReadonlyMap<string, number> {
  const kin = new Map<string, number>(startsOf(doc).map(id => [id, 100] as const));
  for (const id of result.mainSteps) {
    kin.set(id, 100);
  }
  const waiting = [...kin.keys()];
  for (let from = waiting.shift(); from !== undefined; from = waiting.shift()) {
    const has = kin.get(from) ?? 100;
    for (const way of waysOf(doc)) {
      if (way.from === from && !kin.has(way.to)) {
        kin.set(way.to, Math.round(has * Math.max(0, 1 - way.distance / 85)));
        waiting.push(way.to);
      }
    }
  }
  return kin;
}
