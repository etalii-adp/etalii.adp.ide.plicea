/* What keeps the dependency graph's tool from reading a document: its nodes, each with an id, a label and its place,
   and the dependencies between them, each naming its two nodes by their ids. A graph in the form Plicea kept before,
   its nodes and what each needs by their places, is read too, as the graph of now it is (operations.ts, current). */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';

const STATE = oneOf('done', 'doing', 'blocked', 'todo');
const node = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.label, `${at}.label`, text),
    needed(members.x, `${at}.x`, number),
    needed(members.row, `${at}.row`, (value, path) =>
      Number.isInteger(value) ? undefined : `${path} is not a whole number`,
    ),
    maybe(members.link, `${at}.link`, text),
    maybe(members.state, `${at}.state`, STATE),
    maybe(members.owner, `${at}.owner`, text),
  ),
);
const relation = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    maybe(members.label, `${at}.label`, text),
  ),
);
/* the form from before */
const earlierNode = object((members, at) =>
  first(
    needed(members.name, `${at}.name`, text),
    maybe(members.state, `${at}.state`, STATE),
    maybe(members.owner, `${at}.owner`, text),
    maybe(members.link, `${at}.link`, text),
  ),
);
const edge = (value: unknown, path: string): Fault | undefined =>
  Array.isArray(value) && value.length === 2 && value.every(one => Number.isInteger(one))
    ? undefined
    : `${path} is not two places of nodes`;

export const reads = document(doc =>
  doc.elements === undefined && doc.nodes !== undefined
    ? first(needed(doc.nodes, 'nodes', list(earlierNode)), needed(doc.edges, 'edges', list(edge)))
    : first(
        needed(doc.elements, 'elements', list(node)),
        needed(doc.relations, 'relations', list(relation)),
        notesOf(doc),
      ),
);
