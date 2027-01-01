/* What keeps the tool from reading an ontology model: no entity types or relations, or one without what it is drawn
   by. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  not,
  number,
  object,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';

const entity = object((members, at) =>
  first(
    needed(members.name, `${at}.name`, text),
    needed(members.attrs, `${at}.attrs`, list(text)),
    maybe(members.req, `${at}.req`, list(flag)),
    maybe(members.x, `${at}.x`, number),
    maybe(members.y, `${at}.y`, number),
    maybe(members.ext, `${at}.ext`, text),
  ),
);
const entities = object((members, at) =>
  first(...Object.entries(members).map(([id, one]) => entity(one, `${at}.${id}`))),
);
const relation = (value: unknown, path: string): Fault | undefined =>
  Array.isArray(value) && value.length === 3
    ? list(text)(value, path)
    : not(path, 'the entity type it leaves, the one it leads to and what it is called');

export const reads = document(doc =>
  first(needed(doc.entities, 'entities', entities), needed(doc.relations, 'relations', list(relation)), notesOf(doc)),
);
