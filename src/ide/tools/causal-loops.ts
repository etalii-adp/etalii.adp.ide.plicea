/* Diagram: causal loops. */
import type { CausalLoopDocument } from '../types';
import { CausalLoops } from './causal-loops.tsx';
import { leadsTo, viewer } from './shared';

export const causalLoopsTool = viewer<CausalLoopDocument>(CausalLoops, (doc, element, item, named) => {
  const [what, place] = element.split('.');
  const at = Number(place);
  if (what === 'o') {
    const loop = doc.loops[at];
    return loop
      ? {
          icon: 'causalloop',
          title: loop.name,
          subtitle: loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop',
          groups: [
            [
              'Loop',
              [
                ['Name', loop.name],
                ['Type', loop.type === 'R' ? 'Reinforcing: it grows by itself' : 'Balancing: it holds itself back'],
                ['In', item.name],
              ],
            ],
          ],
        }
      : null;
  }
  const variable = doc.variables[at];
  if (!variable) return null;
  const said = (links: CausalLoopDocument['links'], other: 'from' | 'to'): string =>
    links
      .map(
        link =>
          `${doc.variables[link[other]]?.name ?? ''} (${link.sign === '+' ? 'more' : 'less'}${link.delay ? ', later' : ''})`,
      )
      .join(', ') || 'Nothing';
  return {
    icon: 'causalloop',
    title: variable.name,
    subtitle: 'Variable',
    groups: [
      [
        'Variable',
        [
          ['Name', variable.name],
          ['In', item.name],
        ],
      ],
      [
        'Causes',
        [
          ['More of it makes', said(doc.links.filter(link => link.from === at) as CausalLoopDocument['links'], 'to')],
          ['It follows', said(doc.links.filter(link => link.to === at) as CausalLoopDocument['links'], 'from')],
        ],
      ],
      leadsTo(named(variable.link)),
    ],
  };
});
