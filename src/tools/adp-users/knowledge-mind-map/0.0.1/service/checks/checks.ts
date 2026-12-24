/* What is wrong in a mind map's .mm beside what keeps its tool from reading it: a colour that is none of the palette
   and no #rrggbb, a text mode that is none of the three, a note in a colour a note cannot have or of a size a note
   cannot be, and an id that more than one node or note carries. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  checked,
  either,
  flag,
  isObject,
  listOf,
  objectOf,
  number,
  oneOf,
  text,
  textLike,
  wholeFrom,
  type Check,
} from '../../../../../../core/platform/service/checking';
import { COLOURS, NOTE_COLOURS, NOTE_SIZE, TEXT_MODES } from '../../client/operations';

/* a date (2027-03-01), a month (2027-03) or a date and a time of day (2027-03-01T14:30:00), at offset zero */
const time = textLike(
  'a time, as 2027-03-01, 2027-03 or 2027-03-01T14:30:00',
  /^-?\d{4,}-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?)?)?$/,
);
/* a colour as #rrggbb */
const hexColour = textLike('a colour as #rrggbb', /^#[0-9a-fA-F]{6}$/);
const MODE = oneOf(...TEXT_MODES);

const node: Check = (value, path, found) => {
  objectOf(
    {
      id: text,
      text,
      note: text,
      link: text,
      colour: either(oneOf(...COLOURS), hexColour),
      folded: flag,
      mode: MODE,
      children: listOf(node),
    },
    ['text'],
  )(value, path, found);
};

const note: Check = objectOf(
  {
    id: text,
    text,
    colour: oneOf(...NOTE_COLOURS),
    x: number,
    y: number,
    width: wholeFrom(NOTE_SIZE.least.width, NOTE_SIZE.most),
    height: wholeFrom(NOTE_SIZE.least.height, NOTE_SIZE.most),
    author: text,
    addedAt: time,
  },
  ['id', 'text', 'colour', 'x', 'y', 'width', 'height'],
);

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
  checked(document, objectOf({ root: node, mode: MODE, notes: listOf(note) }, ['root']), (doc, found) => {
    const counted = new Map<string, number>();
    idsUnder(doc.root, counted);
    /* an id a note carries as well is said to be carried by nodes and notes */
    const ofNotes = new Set<string>();
    if (Array.isArray(doc.notes)) {
      for (const one of doc.notes) {
        if (isObject(one) && typeof one.id === 'string' && one.id) {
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
