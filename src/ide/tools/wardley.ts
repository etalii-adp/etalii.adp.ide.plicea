/* Diagram: Wardley maps. */
import type { WardleyDocument } from '../types';
import { leadsTo, viewer } from './shared';
import { stageOf, Wardley } from './wardley.tsx';

export const wardleyTool = viewer<WardleyDocument>(Wardley, (doc, element, item, named) => {
  const at = Number(element);
  const component = doc.components[at];
  if (!component) return null;
  const names = (list: readonly number[]): string =>
    list
      .map(other => doc.components[other]?.name)
      .filter(Boolean)
      .join(', ') || 'Nothing';
  return {
    icon: 'wardley',
    title: component.name,
    subtitle: component.user ? 'User' : 'Component',
    groups: [
      [
        'Component',
        [
          ['Name', component.name],
          ['Evolution', stageOf(component.evolution)],
          ['Evolving to', component.evolving === undefined ? 'Staying where it is' : stageOf(component.evolving)],
          [
            'Visibility',
            component.visibility > 0.66
              ? 'Visible to the user'
              : component.visibility > 0.33
                ? 'Behind the scenes'
                : 'Invisible to the user',
          ],
          ['In', item.name],
        ],
      ],
      [
        'Value chain',
        [
          ['Needs', names(doc.needs.filter(need => need[0] === at).map(need => need[1]))],
          ['Needed by', names(doc.needs.filter(need => need[1] === at).map(need => need[0]))],
        ],
      ],
      leadsTo(named(component.link)),
    ],
  };
});
