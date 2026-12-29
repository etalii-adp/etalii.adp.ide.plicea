/* What pushes a trend along the hype cycle, and the phases of the curve. */
import type { HypeGraphDocument, HypeGraphInfluence } from '../document';
import type { Choice, DeepReadonly, PropGroup, Sheets } from '../../../../../core/client/portal/tool/kit';
import { isMonth, monthOf } from '../format/months';
import { addInfluence, removeInfluence } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

export type Trend = HypeGraphDocument['trends'][number];

/* where each of the first three phases of a trend ends */
export const ENDS = ['peakEnd', 'troughEnd', 'slopeEnd'] as const;

/* how many years a trend that is added lasts */
export const YEARS = 6;

/* the trends that something influences, as rows of the Properties: which, and how that is changed */
export const influences = (
  doc: DeepReadonly<HypeGraphDocument>,
  from: 'trend' | 'trigger',
  at: number,
  { change, locked }: Sheets<HypeGraphDocument>,
): PropGroup => {
  const to = doc.influences.filter(influence => influence[from] === at).map(influence => influence.to);
  const by = doc.influences.filter(influence => from === 'trend' && influence.to === at);
  const named = (list: readonly number[]): Choice[] =>
    list.filter(other => doc.trends[other]).map(other => [String(other), nth(doc.trends, other).name]);
  const leading = (other: string): HypeGraphInfluence =>
    from === 'trend' ? { trend: at, to: Number(other) } : { trigger: at, to: Number(other) };
  const others = doc.trends.map((_, other) => other).filter(other => !(from === 'trend' && other === at));
  return [
    'Influences',
    [
      [
        'Influences',
        {
          many: named(to),
          options: named(others.filter(other => !to.includes(other))),
          add: other =>
            void change(doc => {
              addInfluence(doc, leading(other));
            }),
          remove: other =>
            void change(doc => {
              removeInfluence(doc, leading(other));
            }),
          lock: locked,
        },
      ],
      ...(from === 'trend'
        ? [
            [
              'Influenced by',
              by
                .map(influence =>
                  influence.trend === undefined
                    ? doc.triggers[influence.trigger ?? -1]?.name
                    : doc.trends[influence.trend]?.name,
                )
                .filter(Boolean)
                .join(', ') || 'Nothing',
            ] as [string, string],
          ]
        : []),
    ],
  ];
};

/* the phases a trend goes through after its peak, each with its colour */
export const PHASES = [
  ['Peak', 'yellow'],
  ['Trough', 'muted'],
  ['Slope', 'orange'],
  ['Plateau', 'green'],
] as const;

/* One phase of a trend as it is drawn: from which month up to which. */
export interface Phase {
  name: string;
  colour: string;
  from: number;
  to: number;
}

/* The phases a trend shows: as many as it says, from the peak on. A phase ends where the trend says it does, and the
   phases are equally long where it does not. */
export function phasesOf(trend: DeepReadonly<Trend>): Phase[] {
  const start = monthOf(trend.start);
  const stop = Math.max(start, monthOf(trend.stop)) + 1;
  const count = Math.min(4, Math.max(1, Math.round(trend.phases) || 1));
  const ends = [trend.peakEnd, trend.troughEnd, trend.slopeEnd];
  let from = start;
  return Array.from({ length: count }, (_, i) => {
    const given = ends[i];
    const even = start + ((stop - start) * (i + 1)) / count;
    const to =
      i === count - 1 ? stop : Math.min(stop, Math.max(from, given && isMonth(given) ? monthOf(given) + 1 : even));
    const phase = { name: nth(PHASES, i)[0], colour: nth(PHASES, i)[1], from, to };
    from = to;
    return phase;
  });
}
