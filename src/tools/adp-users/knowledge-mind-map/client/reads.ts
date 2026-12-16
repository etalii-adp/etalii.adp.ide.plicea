/* What keeps the mind map's tool from reading a document: a central topic with a text, and under every node branches
   that are nodes. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  object,
  text,
  type Fault,
} from '../../../../core/platform/client/reading';

const node = (value: unknown, path: string): Fault =>
  object((members, at) =>
    first(
      maybe(members.id, `${at}.id`, text),
      needed(members.text, `${at}.text`, text),
      maybe(members.note, `${at}.note`, text),
      maybe(members.link, `${at}.link`, text),
      maybe(members.colour, `${at}.colour`, text),
      maybe(members.folded, `${at}.folded`, flag),
      maybe(members.children, `${at}.children`, list(node)),
    ),
  )(value, path);

export const reads = document(doc => needed(doc.root, 'root', node));
