/* The entity types of an ontology model as Link lists them (src/core/platform/service/items.ts): each by its id. One
   that was linked and updated elsewhere takes its id and its name here too, with the relations that name it. */
import type { ItemsForm, LinkableItem } from '../../../../../../core/platform/service/items';
import { form as file } from '../../disk/disk';
import type { OntologyDocument } from '../../document';

export const items: ItemsForm<OntologyDocument> = {
  read: text => file.text.read(text) as OntologyDocument,
  write: (document, was) => file.text.write(document, was),
  items: doc =>
    Object.entries(doc.entities).map(([id, type]): LinkableItem => ({
      key: id,
      id,
      name: type.name,
      path: [],
      what: 'Entity type',
    })),
  update: (doc, { key, newId, name }) => {
    if (!Object.hasOwn(doc.entities, key)) {
      return undefined;
    }
    const idOf = (id: string): string => (id === key ? (newId ?? id) : id);
    return {
      ...structuredClone(doc),
      entities: Object.fromEntries(
        Object.entries(doc.entities).map(([id, type]) => [
          idOf(id),
          { ...type, ...(id === key && name !== undefined ? { name } : {}) },
        ]),
      ),
      relations: doc.relations.map(([from, to, label]) => [idOf(from), idOf(to), label]),
    };
  },
  accepts: id => /^[\w-]{1,64}$/.test(id),
};
