/* What keeps the mind map's tool from reading a document: a central topic with a text, under every node branches that
   are nodes, a text mode that is one of the three, and notes that each have an id, a text, a colour, a place and a
   size. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';

const node = (value: unknown, path: string): Fault | undefined =>
  object((members, at) =>
    first(
      maybe(members.id, `${at}.id`, text),
      needed(members.text, `${at}.text`, text),
      maybe(members.note, `${at}.note`, text),
      maybe(members.link, `${at}.link`, text),
      maybe(members.colour, `${at}.colour`, text),
      maybe(members.folded, `${at}.folded`, flag),
      maybe(members.mode, `${at}.mode`, MODE),
      maybe(members.children, `${at}.children`, list(node)),
    ),
  )(value, path);

const MODE = oneOf('compact', 'expanded', 'multiline');

const note = (value: unknown, path: string): Fault | undefined =>
  object((members, at) =>
    first(
      needed(members.id, `${at}.id`, text),
      needed(members.text, `${at}.text`, text),
      needed(members.colour, `${at}.colour`, text),
      needed(members.x, `${at}.x`, number),
      needed(members.y, `${at}.y`, number),
      needed(members.width, `${at}.width`, number),
      needed(members.height, `${at}.height`, number),
      maybe(members.author, `${at}.author`, text),
      maybe(members.addedAt, `${at}.addedAt`, text),
    ),
  )(value, path);

export const reads = document(doc =>
  first(needed(doc.root, 'root', node), maybe(doc.mode, 'mode', MODE), maybe(doc.notes, 'notes', list(note))),
);
