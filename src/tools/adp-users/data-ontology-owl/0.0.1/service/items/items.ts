/* The entities of an OWL ontology as Link lists them (src/core/platform/service/items.ts): each class, property,
   individual and datatype by its link id where it was linked, else by @ and its IRI, named as it shows, under the
   names of the classes or properties above it. An entity that was linked and updated elsewhere takes the new id as
   Plicea's annotation of it (model/edit.ts, setItemId) and the new name as its label, each written into the text as a
   change of its own statement alone. A text that is not Turtle lists nothing and takes no update. */
import {
  placeOfKey,
  type ItemsForm,
  type ItemUpdate,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import type { OwlText } from '../../document';
import { iri } from '../../format/turtle';
import { LABEL, SORTS, SORT_NAMES, ontologyOfText, type Ontology } from '../../model/owl';
import { keyOfEntity, entitiesOf, pathOf, shownName } from '../../model/ontology-parts';
import { Editing, setAnnotation } from '../../model/entities';
import { setItemId } from '../../model/edit';

/* the IRI of the entity a key names, where the ontology has it */
function entityOfKey(ontology: Ontology, key: string): string | undefined {
  const place = placeOfKey(key);
  if (place !== undefined) {
    return ontology.entities.has(place) && !ontology.entities.get(place)?.id ? place : undefined;
  }
  return [...ontology.entities.values()].find(one => one.id === key)?.iri;
}

export const items: ItemsForm<OwlText> = {
  read: text => text,
  write: text => text,
  items: text => {
    const ontology = ontologyOfText(text);
    if (ontology.turtle.fault) {
      return [];
    }
    const seen = new Set<string>();
    return SORTS.flatMap(sort =>
      entitiesOf(ontology, sort).flatMap((entity): LinkableItem[] => {
        if (seen.has(entity.iri)) {
          return [];
        }
        seen.add(entity.iri);
        return [
          {
            key: keyOfEntity(ontology, entity.iri),
            ...(entity.id ? { id: entity.id } : {}),
            name: shownName(ontology, entity.iri),
            path: pathOf(ontology, entity.iri, sort),
            what: SORT_NAMES[sort][0],
          },
        ];
      }),
    );
  },
  update: (text: OwlText, update: ItemUpdate) => {
    const ontology = ontologyOfText(text);
    if (ontology.turtle.fault) {
      return undefined;
    }
    const value = entityOfKey(ontology, update.key);
    if (!value) {
      return undefined;
    }
    const editing = new Editing(text);
    if (update.newId) {
      setItemId(editing, value, update.newId);
    }
    if (update.name !== undefined && update.name.trim() && update.name !== shownName(ontology, value)) {
      setAnnotation(editing, iri(value), LABEL, update.name, 'en');
    }
    return editing.text();
  },
  /* a link id is kept as a plain literal: letters and digits, as Link makes them */
  accepts: id => /^[0-9A-Za-z_-]{6,64}$/.test(id),
};
