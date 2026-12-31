/* What is wrong in a mind map's .mm beside what keeps its tool from reading it: a color that is none of the palette
   and no #rrggbb, a text mode that is none of the three, and an id that more than one node carries, or a node and a
   note. What is wrong with a note itself is said as it is in every tool that has notes. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  checked,
  either,
  flag,
  isObject,
  listOf,
  objectOf,
  oneOf,
  text,
  textLike,
  type Check,
} from '../../../../../../core/platform/service/checking';
import { COLORS, TEXT_MODES } from '../../format/operations';

/* a color as #rrggbb */
const hexColor = textLike('a color as #rrggbb', /^#[0-9a-fA-F]{6}$/);
const MODE = oneOf(...TEXT_MODES);

const node: Check = (value, path, found) => {
  objectOf(
    {
      id: text,
      text,
      note: text,
      link: text,
      colour: either(oneOf(...COLORS), hexColor),
      folded: flag,
      mode: MODE,
      children: listOf(node),
    },
    ['text'],
  )(value, path, found);
};

/* every id of the nodes under one, with how often it is carried */
function idsUnder(value: unknown, counted: Map<string, number>): void {
  if (!isObject(value)) {
    return;
  }
  if (typeof value.id === 'string' && value.id) {
    counted.set(value.id, (counted.get(value.id) ?? 0) + 1);
  }
  if (Array.isArray(value.children)) {
    for (const child of value.children) {
      idsUnder(child, counted);
    }
  }
}

export const checks: DocumentChecks = ({ document }) =>
  checked(document, objectOf({ root: node, mode: MODE }, ['root']), (doc, found) => {
    const counted = new Map<string, number>();
    idsUnder(doc.root, counted);
    /* an id a note carries as well is said to be carried by nodes and notes */
    const ofNotes = new Set<string>();
    if (Array.isArray(doc.notes)) {
      for (const one of doc.notes) {
        if (isObject(one) && typeof one.id === 'string' && one.id && !ofNotes.has(one.id)) {
          counted.set(one.id, (counted.get(one.id) ?? 0) + 1);
          ofNotes.add(one.id);
        }
      }
    }
    for (const [id, times] of counted) {
      if (times > 1) {
        found.push(
          `the id "${id}" is carried by ${times} ${ofNotes.has(id) ? 'nodes and notes' : 'nodes'}; an id is carried by one`,
        );
      }
    }
  });
