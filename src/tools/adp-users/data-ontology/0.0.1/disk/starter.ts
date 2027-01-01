/* What a new ontology model starts with: two entity types with a relation between them, to rename and add to. */
import { newShortGuid } from '../../../../../core/platform/ids';
import { emptyOntology, type OntologyDocument } from '../document';

export const newExampleFile = (): OntologyDocument => {
  const [customer, order] = [newShortGuid(), newShortGuid()];
  return {
    entities: {
      [customer]: { name: 'Customer', attrs: ['name: text', 'since: date'], x: 0, y: 0 },
      [order]: { name: 'Order', attrs: ['number: text', 'placedOn: date', 'total: EUR'], x: 290, y: 0 },
    },
    relations: [[customer, order, 'places']],
  };
};

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptyOntology;
