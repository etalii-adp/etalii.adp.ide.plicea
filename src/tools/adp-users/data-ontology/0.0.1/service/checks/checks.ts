/* What is wrong in the model.did of an ontology model beside what keeps its tool from reading it: an entity type that
   lacks its name or its attributes, and a relation that leads from or to an entity type that is not there. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  type Check,
  checked,
  flag,
  isObject,
  listOf,
  number,
  objectOf,
  text,
} from '../../../../../../core/platform/service/checking';

const entity = objectOf({ name: text, attrs: listOf(text), req: listOf(flag), x: number, y: number, ext: text }, [
  'name',
  'attrs',
]);
const entities: Check = (value, path, found) => {
  if (!isObject(value)) {
    found.push(`${path} is not an object`);
    return;
  }
  for (const [id, one] of Object.entries(value)) {
    entity(one, `${path}.${id}`, found);
  }
};
const relation: Check = (value, path, found) => {
  if (!Array.isArray(value) || value.length !== 3 || value.some(part => typeof part !== 'string')) {
    found.push(`${path} is not a relation: the entity type it leaves, the one it leads to and what it is called`);
  }
};
/* the notes on it are checked where every diagram's are (src/core/platform/service/notes/checks.ts) */
const MODEL = objectOf({ entities, relations: listOf(relation), notes: () => undefined }, ['entities', 'relations']);

export const checks: DocumentChecks = ({ document }) =>
  checked(document, MODEL, (model, found) => {
    const there = isObject(model.entities) ? model.entities : {};
    const relations: unknown[] = Array.isArray(model.relations) ? model.relations : [];
    relations.forEach((one, at) => {
      const ends: unknown[] = Array.isArray(one) ? one.slice(0, 2) : [];
      ends.forEach((id, end) => {
        if (typeof id === 'string' && !Object.hasOwn(there, id)) {
          found.push(`relations[${at}][${end}] names the entity type "${id}", which is not there`);
        }
      });
    });
  });
