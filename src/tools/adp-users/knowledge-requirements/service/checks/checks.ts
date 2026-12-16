/* What is wrong in hierarchical requirements: each requirement an id, a title, a state and a priority of their own
   words, and the requirements under it; and an id that more than one requirement carries. */
import type { DocumentChecks } from '../../../../../core/platform/service/statement';
import {
  checked,
  isObject,
  listOf,
  objectOf,
  oneOf,
  text,
  type Check,
} from '../../../../../core/platform/service/checking';

const requirement: Check = (value, path, found) =>
  objectOf(
    {
      id: text,
      title: text,
      text,
      state: oneOf('Draft', 'Approved', 'Implemented', 'Verified'),
      priority: oneOf('Must', 'Should', 'Could'),
      link: text,
      children: listOf(requirement),
    },
    ['id', 'title'],
  )(value, path, found);

function idsUnder(list: unknown, counted: Map<string, number>): void {
  for (const one of Array.isArray(list) ? list : []) {
    if (!isObject(one)) continue;
    if (typeof one.id === 'string' && one.id) counted.set(one.id, (counted.get(one.id) ?? 0) + 1);
    idsUnder(one.children, counted);
  }
}

export const checks: DocumentChecks = ({ document }) =>
  checked(document, objectOf({ requirements: listOf(requirement) }, ['requirements']), (doc, found) => {
    const counted = new Map<string, number>();
    idsUnder(doc.requirements, counted);
    for (const [id, times] of counted)
      if (times > 1) found.push(`the id "${id}" is carried by ${times} requirements; an id is carried by one`);
  });
