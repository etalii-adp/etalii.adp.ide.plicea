/* What is worked out from a values compass: where each value stands, which two are asked next, and where the comparisons
   contradict each other. None of it is kept, and nothing here draws.

   A comparison divides one point between its two values: all of it to the one that matters more, or half to each where
   they matter as much. Where a compass also asks by how much, "more" gives three quarters and "much more" all of it. A
   value stands by the share it got of the points it could get, so that one that was asked about less often is not
   behind for that; what was skipped counts for nothing. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { CompassComparison, CompassDocument } from '../document';
import { nth } from '../../../../../core/platform/present';

type Compass = DeepReadonly<CompassDocument>;
type Comparison = DeepReadonly<CompassComparison>;

/** What two values are known by together, whichever comes first. */
export const pairOf = (one: string, other: string): string => (one < other ? `${one} ${other}` : `${other} ${one}`);

/** The comparisons that count, by their pair: between two values of the compass, and the last where there are more. */
export function answersOf(doc: Compass): Map<string, Comparison> {
  const values = new Set(doc.values.map(value => value.id));
  return new Map(
    doc.comparisons
      .filter(one => one.from !== one.to && values.has(one.from) && values.has(one.to))
      .map(one => [pairOf(one.from, one.to), one]),
  );
}

/** Where a value stands. */
export interface Standing {
  readonly id: string;
  /* the share of the points it got, from 0 to 1; nothing where it was not weighed yet */
  readonly share: number | null;
  /* its rank, counted from 1 and shared by values that stand alike */
  readonly rank: number | null;
  readonly weighed: number;
}
const POINTS = { choice: { much: 1, more: 1, equal: 0.5 }, degrees: { much: 1, more: 0.75, equal: 0.5 } } as const;
/* shares this near are the same: they are sums of quarters, divided */
const ALIKE = 1e-9;

/** Where every value stands, the most valued first; values that were not weighed yet come last. */
export function standingsOf(doc: Compass): Standing[] {
  const got = new Map(doc.values.map(value => [value.id, { points: 0, weighed: 0 }]));
  for (const { from, to, by } of answersOf(doc).values()) {
    if (by === 'skipped') {
      continue;
    }
    const points = POINTS[doc.scale][by];
    for (const [id, gets] of [
      [to, points],
      [from, 1 - points],
    ] as const) {
      const one = got.get(id);
      if (one) {
        one.points += gets;
        one.weighed++;
      }
    }
  }
  const shares = [...got].map(([id, { points, weighed }]) => ({
    id,
    weighed,
    share: weighed ? points / weighed : null,
  }));
  shares.sort((a, b) => (b.share ?? -1) - (a.share ?? -1));
  return shares.map(one => {
    const { share } = one;
    return {
      ...one,
      rank: share === null ? null : 1 + shares.filter(other => (other.share ?? -1) > share + ALIKE).length,
    };
  });
}
/** The most valued, as many as are thought through as virtues; none before anything was weighed. */
export const topOf = (doc: Compass): string[] =>
  standingsOf(doc)
    .filter(one => one.rank !== null)
    .slice(0, doc.reflect)
    .map(one => one.id);

/* a number of a text that stays the same, so that everybody is asked the same pairs in the same order */
function numberOf(text: string): number {
  let number = 2166136261;
  for (const letter of text) {
    number = Math.imul(number ^ (letter.codePointAt(0) ?? 0), 16777619);
  }
  return number >>> 0;
}
export type Pair = readonly [left: string, right: string];
/** Every two values, in the order they are asked, which is mixed, as is which of the two stands at the left. */
export function pairsOf(doc: Compass): Pair[] {
  const ids = doc.values.map(value => value.id);
  const pairs = ids.flatMap((one, at) =>
    ids.slice(at + 1).map(other => {
      const number = numberOf(pairOf(one, other));
      return { number, pair: (number % 2 ? [one, other] : [other, one]) satisfies Pair };
    }),
  );
  return pairs.sort((a, b) => a.number - b.number).map(one => one.pair);
}
export interface Progress {
  readonly all: number;
  readonly answered: number;
  readonly open: readonly Pair[];
  readonly skipped: readonly Pair[];
}
/** How far the weighing is. */
export function progressOf(doc: Compass): Progress {
  const [pairs, answers] = [pairsOf(doc), answersOf(doc)];
  const by = ([one, other]: Pair): string | undefined => answers.get(pairOf(one, other))?.by;
  const [open, skipped] = [pairs.filter(pair => !by(pair)), pairs.filter(pair => by(pair) === 'skipped')];
  return { all: pairs.length, answered: pairs.length - open.length - skipped.length, open, skipped };
}

/** Comparisons that cannot all hold: each value matters more than the next, or as much, and the last than the first. */
export interface Contradiction {
  readonly values: readonly string[];
  /* the comparison between each value and the next, and between the last and the first */
  readonly comparisons: readonly Comparison[];
}
interface Step {
  readonly to: string;
  readonly of: Comparison;
}
/* the shortest way down from one value to another, by what matters less or as much; nothing where there is none */
function wayDown(steps: ReadonlyMap<string, readonly Step[]>, from: string, to: string): Step[] | null {
  const came = new Map<string, { before: string; step: Step }>();
  const queue = [from];
  for (const id of queue) {
    if (id === to) {
      break;
    }
    for (const step of steps.get(id) ?? []) {
      if (step.to !== from && !came.has(step.to)) {
        came.set(step.to, { before: id, step });
        queue.push(step.to);
      }
    }
  }
  const way: Step[] = [];
  for (let id = to; id !== from;) {
    const last = came.get(id);
    if (!last) {
      return null;
    }
    way.unshift(last.step);
    id = last.before;
  }
  return way;
}
/** The contradictions of a compass, the shortest first and each once. */
export function contradictionsOf(doc: Compass): Contradiction[] {
  const steps = new Map<string, Step[]>(doc.values.map(value => [value.id, []]));
  const answers = [...answersOf(doc).values()].filter(one => one.by !== 'skipped');
  for (const of of answers) {
    steps.get(of.to)?.push({ to: of.from, of });
    if (of.by === 'equal') {
      steps.get(of.from)?.push({ to: of.to, of });
    }
  }
  const found = new Map<string, Contradiction>();
  for (const last of answers) {
    /* what says that `to` matters more is contradicted by a way down from `from` to it */
    const way = last.by === 'equal' ? null : wayDown(steps, last.from, last.to);
    if (!way) {
      continue;
    }
    const values = [last.from, ...way.map(step => step.to)];
    const key = [...values].sort((a, b) => (a < b ? -1 : 1)).join(' ');
    if (!found.has(key)) {
      found.set(key, { values, comparisons: [...way.map(step => step.of), last] });
    }
  }
  /* one that goes round by way of values that contradict each other already says nothing new */
  const kept: Contradiction[] = [];
  for (const one of [...found.values()].sort((a, b) => a.values.length - b.values.length)) {
    if (!kept.some(other => other.values.every(value => one.values.includes(value)))) {
      kept.push(one);
    }
  }
  return kept;
}
/** A contradiction in words. */
export function contradictionSaid(doc: Compass, { values, comparisons }: Contradiction): string {
  const name = (id: string): string => doc.values.find(value => value.id === id)?.name ?? id;
  const parts = comparisons.map(
    (one, at) =>
      `${name(nth(values, at))} ${one.by === 'equal' ? 'as much as' : 'over'} ${name(nth(values, (at + 1) % values.length))}`,
  );
  return `${parts.slice(0, -1).join(', ')}, yet ${parts.at(-1) ?? ''}`;
}
