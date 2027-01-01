/* How an ontology model is shared by a collaboration (etalii.adp spec 102): each entity type, each relation and each
   note an object of its own, so that two people who change two of them keep both changes. */
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';
import { emptyOntology, type Entity, type OntologyDocument, type OntologyRelation } from '../../document';

const isTable = (value: unknown): boolean => typeof value === 'object' && value !== null && !Array.isArray(value);
const isModel = (value: unknown): value is OntologyDocument =>
  isTable(value) &&
  isTable((value as OntologyDocument).entities) &&
  Array.isArray((value as OntologyDocument).relations);

export const form: Sharing = sharedWithNotes(kit =>
  kit.partsForm<OntologyDocument>({
    kind: 'data-ontology',
    fileKind: 'adp/data-ontology@0.0.1',
    called: 'Ontology model',
    isDocument: isModel,
    empty: emptyOntology,
    partsOf: doc => [
      ...Object.entries(doc.entities).map(([key, value]) => ({ list: 'entities', key, value })),
      ...[...new Map(doc.relations.map(value => [value.join(' > '), value]))].map(([key, value]) => ({
        list: 'relations',
        key,
        value,
      })),
    ],
    docOf: parts => {
      const types = parts.filter(part => part.list === 'entities');
      const there = new Set(types.map(part => part.key));
      return {
        entities: Object.fromEntries(types.map(part => [part.key, part.value as Entity])),
        /* a relation whose entity type somebody else took away goes with it */
        relations: parts
          .filter(part => part.list === 'relations')
          .map(part => part.value as OntologyRelation)
          .filter(([from, to]) => there.has(from) && there.has(to)),
      };
    },
    text: file.text,
  }),
);
