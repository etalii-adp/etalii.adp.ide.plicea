/* What keeps the knowledge graph's tool from reading a document: its types, the relations between them, its nodes, each
   with an id, a type and a name, and what relates them, each a node, a relation and a node. A type or a node that is
   named and is not there is no fault here: it is listed in the Problems (service/checks). */
import {
  document,
  first,
  isObject,
  list,
  maybe,
  needed,
  not,
  object,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';

const type = object((members, at) =>
  first(
    needed(members.name, `${at}.name`, text),
    needed(members.colour, `${at}.colour`, text),
    needed(members.properties, `${at}.properties`, list(text)),
    maybe(members.link, `${at}.link`, text),
  ),
);
const relation = object((members, at) =>
  first(
    needed(members.name, `${at}.name`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
  ),
);
const values = (value: unknown, path: string): Fault | undefined =>
  isObject(value) ? undefined : not(path, 'an object');
const node = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.type, `${at}.type`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.values, `${at}.values`, values),
  ),
);
const edge = (value: unknown, path: string): Fault | undefined =>
  Array.isArray(value) && value.length === 3 && value.every(one => typeof one === 'string')
    ? undefined
    : not(path, 'a node, a relation and a node');

export const reads = document(doc =>
  first(
    needed(doc.types, 'types', list(type)),
    needed(doc.relations, 'relations', list(relation)),
    needed(doc.nodes, 'nodes', list(node)),
    needed(doc.edges, 'edges', list(edge)),
  ),
);
