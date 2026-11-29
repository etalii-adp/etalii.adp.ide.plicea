/* Designer: hierarchical requirements. */
import type { DeepReadonly, Requirement, RequirementsDocument } from '../types';
import { Requirements } from './requirements.tsx';
import { leadsTo, viewer } from './shared';

/* the requirement a path names: the places from the top down, with dots between them */
export function requirementAt(
  doc: DeepReadonly<RequirementsDocument>,
  path: string,
): DeepReadonly<Requirement> | undefined {
  let list: DeepReadonly<Requirement[]> | undefined = doc.requirements;
  let found: DeepReadonly<Requirement> | undefined;
  for (const place of path.split('.')) {
    found = list?.[Number(place)];
    list = found?.children;
  }
  return found;
}

export const requirementsTool = viewer<RequirementsDocument>(Requirements, (doc, path, item, named) => {
  const requirement = requirementAt(doc, path);
  if (!requirement) return null;
  const depth = path.split('.').length - 1;
  return {
    icon: 'reqtree',
    title: requirement.title,
    subtitle: `${requirement.id} · ${depth ? 'Requirement' : 'Goal'}`,
    groups: [
      [
        'Requirement',
        [
          ['Id', requirement.id],
          ['Title', requirement.title],
          ['State', requirement.state ?? 'Draft'],
          ['Priority', requirement.priority ?? 'Not set'],
          ['Under it', String(requirement.children?.length ?? 0)],
          ['In', item.name],
        ],
      ],
      !!requirement.text && ['Text', [['Text', requirement.text]]],
      leadsTo(named(requirement.link)),
    ],
  };
});
