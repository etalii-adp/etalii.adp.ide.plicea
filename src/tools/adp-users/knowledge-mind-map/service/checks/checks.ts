/* What is wrong in a mind map's .mm beside what keeps its tool from reading it: a colour that is none of the palette
   and no #rrggbb, and an id that more than one node carries. */
import type { DocumentChecks } from '../../../../../core/platform/service/statement';
import {
  checked,
  either,
  flag,
  hexColour,
  isObject,
  listOf,
  objectOf,
  oneOf,
  text,
  type Check,
} from '../../../../../core/platform/service/checking';
import { COLOURS } from '../../client/operations';

const node: Check = (value, path, found) =>
  objectOf(
    {
      id: text,
      text,
      note: text,
      link: text,
      colour: either(oneOf(...COLOURS), hexColour),
      folded: flag,
      children: listOf(node),
    },
    ['text'],
  )(value, path, found);

/* every id of the nodes under one, with how often it is carried */
function idsUnder(value: unknown, counted: Map<string, number>): void {
  if (!isObject(value)) return;
  if (typeof value.id === 'string' && value.id) counted.set(value.id, (counted.get(value.id) ?? 0) + 1);
  if (Array.isArray(value.children)) for (const child of value.children) idsUnder(child, counted);
}

export const checks: DocumentChecks = ({ document }) =>
  checked(document, objectOf({ root: node }, ['root']), (doc, found) => {
    const counted = new Map<string, number>();
    idsUnder(doc.root, counted);
    for (const [id, times] of counted)
      if (times > 1) found.push(`the id "${id}" is carried by ${times} nodes; an id is carried by one`);
  });
