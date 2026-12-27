/* An ontology model holds its entity types: they are items under it that no file of their own keeps. Its file names
   each of them as well, so that the hierarchy can show them before anybody opens the model; the document its tool
   reads does not. */
import type { EntityContent, OntologyDocument } from '../../document';
import type { Item, Relation } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { InsideForm } from '../../../../../../core/platform/service/inside';
import { present } from '../../../../../../core/platform/present';

/* an entity type as the file of its model holds it */
type KeptEntity = EntityContent & { name: string };
interface KeptOntology {
  entities: Record<string, KeptEntity>;
  relations: OntologyDocument['relations'];
}

/* how tall an entity type is drawn, so that a new one goes under the others */
const height = (entity: EntityContent): number => 38 + entity.attrs.length * 19;

export const form: InsideForm<OntologyDocument, Item> = {
  holds: 'entity',
  heldIn: file =>
    Object.entries((file as KeptOntology).entities).map(([id, entity]) => ({
      id,
      name: entity.name,
      external: !!entity.ext,
    })),
  kept: (doc, nameOf) =>
    ({
      entities: Object.fromEntries(
        Object.entries(doc.entities).map(([id, entity]) => [id, { name: nameOf(id), ...entity }]),
      ),
      relations: doc.relations,
    }) satisfies KeptOntology,
  read: file => {
    const doc = file as KeptOntology;
    return {
      entities: Object.fromEntries(
        Object.entries(doc.entities).map(([id, { name: _name, ...entity }]) => [id, entity]),
      ),
      relations: doc.relations,
    };
  },
  /* a new entity type is placed under the ones that were there, and beside the others that are new */
  added(doc, id, siblings) {
    const placed = siblings.filter(sibling => doc.entities[sibling.id]?.x !== undefined);
    return {
      ...doc,
      entities: {
        ...doc.entities,
        [id]: {
          attrs: [],
          x: (placed.filter(other => other.fresh).length % 4) * 250,
          y:
            Math.max(
              0,
              ...placed
                .filter(other => !other.fresh)
                .map(
                  other =>
                    (present(doc.entities[other.id], 'doc.entities[other.id]').y ?? 0) +
                    height(present(doc.entities[other.id], 'doc.entities[other.id]')),
                ),
            ) + 40,
        },
      },
    };
  },
  /* an entity type leaves with the relations it was in */
  removed(doc, id) {
    const { [id]: _gone, ...entities } = doc.entities;
    return { entities, relations: doc.relations.filter(([from, to]) => from !== id && to !== id) };
  },
  /* the relations on the model, and on each entity type its attributes and its place */
  shown(doc, model, itemOf) {
    const entities = doc?.entities ?? {};
    model.relations = (doc?.relations ?? []).flatMap(([fromId, toId, label]): Relation[] => {
      const from = itemOf(fromId);
      const to = itemOf(toId);
      return from && to ? [[from, to, label]] : [];
    });
    for (const entity of (model.children ?? []) as Array<typeof model>) {
      const content: EntityContent = entities[entity.id] ?? { attrs: [] };
      entity.attributes = content.attrs;
      /* where nobody said, the first two attributes are the required ones */
      entity.required = content.req ?? content.attrs.map((_, i) => i < 2);
      entity.definedIn = content.ext;
      entity.diagramX = content.x;
      entity.diagramY = content.y;
    }
  },
};
