/* Diagram: dependency graphs. */
import type { DependencyDocument } from '../types';
import { Dependencies, STATES } from './dependencies.tsx';
import { leadsTo, viewer } from './shared';

export const dependenciesTool = viewer<DependencyDocument>(Dependencies, (doc, element, item, named) => {
  const at = Number(element);
  const node = doc.nodes[at];
  if (!node) return null;
  const names = (list: readonly number[]): string =>
    list
      .map(other => doc.nodes[other]?.name)
      .filter(Boolean)
      .join(', ') || 'Nothing';
  return {
    icon: 'depgraph',
    title: node.name,
    subtitle: STATES[node.state ?? 'todo'].label,
    groups: [
      [
        'Node',
        [
          ['Name', node.name],
          ['State', STATES[node.state ?? 'todo'].label, node.state === 'blocked'],
          ['Owner', node.owner || 'Nobody yet'],
          ['In', item.name],
        ],
      ],
      [
        'Dependencies',
        [
          ['Needs', names(doc.edges.filter(edge => edge[0] === at).map(edge => edge[1]))],
          ['Needed by', names(doc.edges.filter(edge => edge[1] === at).map(edge => edge[0]))],
        ],
      ],
      leadsTo(named(node.link)),
    ],
  };
});
