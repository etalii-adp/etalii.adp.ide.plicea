/* Diagram: Gartner hype cycles. */
import type { HypeCycleDocument } from '../types';
import { HypeCycle, phaseOf } from './hype-cycle.tsx';
import { leadsTo, viewer } from './shared';

export const hypeCycleTool = viewer<HypeCycleDocument>(HypeCycle, (doc, element, item, named) => {
  const trend = doc.trends[Number(element)];
  if (!trend) return null;
  return {
    icon: 'hypecycle',
    title: trend.name,
    subtitle: phaseOf(trend.at),
    groups: [
      [
        'Trend',
        [
          ['Name', trend.name],
          ['Phase', phaseOf(trend.at)],
          ['Plateau in', trend.plateau === 'obsolete before' ? 'Obsolete before the plateau' : trend.plateau],
          ['In', item.name],
        ],
      ],
      !!trend.note && ['Note', [['Note', trend.note]]],
      leadsTo(named(trend.link)),
    ],
  };
});
