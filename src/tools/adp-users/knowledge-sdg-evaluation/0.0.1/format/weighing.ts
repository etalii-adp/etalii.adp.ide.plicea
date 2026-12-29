/* What the verdicts of an evaluation come to: for each target what the document does for it, and what of that is only
   proposed or seen differently. Nothing here adds goals up to one score, which would hide what works against one. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { Direction, SdgDocument, SdgNoConnection, SdgVerdict } from '../document';
import { DIRECTIONS } from '../disk/values';
import { TARGETS } from './goals';

export type Evaluation = DeepReadonly<SdgDocument>;
export type Verdict = DeepReadonly<SdgVerdict>;
/** What a target is in an evaluation: what the document does for it, that it has nothing to do with it, or that nobody
    weighed it yet. */
export type State = Direction | 'none' | 'open';
export const STATES: readonly State[] = [...DIRECTIONS, 'none', 'open'];

export interface Weighed {
  readonly byPassage: ReadonlyMap<string, readonly Verdict[]>;
  readonly byTarget: ReadonlyMap<string, readonly Verdict[]>;
  readonly none: ReadonlyMap<string, DeepReadonly<SdgNoConnection>>;
  /* the verdicts of a passage on a target that others see differently, by their ids */
  readonly disputed: ReadonlySet<string>;
}

function grouped(verdicts: readonly Verdict[], by: 'passage' | 'target'): Map<string, Verdict[]> {
  const groups = new Map<string, Verdict[]>();
  for (const verdict of verdicts) {
    const group = groups.get(verdict[by]);
    if (group) {
      group.push(verdict);
    } else {
      groups.set(verdict[by], [verdict]);
    }
  }
  return groups;
}
const says = (verdict: Verdict): string => `${verdict.direction} ${verdict.substance ?? ''}`;

/** The verdicts of an evaluation by passage and by target, the targets without a connection, and what is seen differently. */
export function weighed(doc: Evaluation): Weighed {
  const byPassage = grouped(doc.verdicts, 'passage');
  const disputed = new Set<string>();
  for (const verdicts of byPassage.values()) {
    for (const one of verdicts) {
      if (verdicts.some(other => other.target === one.target && says(other) !== says(one))) {
        disputed.add(one.id);
      }
    }
  }
  return {
    byPassage,
    byTarget: grouped(doc.verdicts, 'target'),
    none: new Map(doc.noConnection.map(one => [one.target, one])),
    disputed,
  };
}
/** What a target is, everything the document does for it once: it can help and hinder the same one. */
export function statesOf(target: string, { byTarget, none }: Weighed): readonly State[] {
  const verdicts = byTarget.get(target) ?? [];
  const found = DIRECTIONS.filter(direction => verdicts.some(one => one.direction === direction));
  return found.length ? found : [none.has(target) ? 'none' : 'open'];
}
/** How many targets there are of each state. */
export function tally(at: Weighed): Readonly<Record<State, number>> {
  const counted = { for: 0, against: 0, named: 0, none: 0, open: 0 };
  for (const { number } of TARGETS) {
    for (const state of statesOf(number, at)) {
      counted[state]++;
    }
  }
  return counted;
}

export interface Sum {
  readonly all: number;
  readonly proposed: number;
  readonly of: Readonly<Record<Direction, number>>;
}
/** How many verdicts there are of each direction, and how many of them are only proposed. */
export function sumOf(verdicts: readonly Verdict[]): Sum {
  const of = { for: 0, against: 0, named: 0 };
  let proposed = 0;
  for (const verdict of verdicts) {
    of[verdict.direction]++;
    proposed += verdict.proposed ? 1 : 0;
  }
  return { all: verdicts.length, proposed, of };
}
/** The verdicts of several passages, one after another. */
export const verdictsOf = (passages: ReadonlyArray<{ readonly id: string }>, { byPassage }: Weighed): Verdict[] =>
  passages.flatMap(passage => byPassage.get(passage.id) ?? []);

/** What each is called. */
export const DIRECTION_NAMES: Readonly<Record<Direction, string>> = {
  for: 'Advances',
  against: 'Works against',
  named: 'Only named',
};
export const STATE_NAMES: Readonly<Record<State, string>> = {
  ...DIRECTION_NAMES,
  none: 'No connection',
  open: 'Not weighed',
};
export const SUBSTANCE_NAMES = { fully: 'In full', partly: 'In part' } as const;
/** What each score of two targets means. */
export const SCORES: ReadonlyArray<readonly [score: number, says: string]> = [
  [3, 'one cannot do without the other'],
  [2, 'one advances the other'],
  [1, 'one makes room for the other'],
  [0, 'no real effect'],
  [-1, 'one limits the other'],
  [-2, 'one works against the other'],
  [-3, 'one makes the other impossible'],
];
export const signed = (score: number): string => (score > 0 ? `+${score}` : score < 0 ? `−${-score}` : '0');
export const scoreSaid = (score: number): string =>
  `${signed(score)}, ${SCORES.find(([one]) => one === score)?.[1] ?? ''}`;
