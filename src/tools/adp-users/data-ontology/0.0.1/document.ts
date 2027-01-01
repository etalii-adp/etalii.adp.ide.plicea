/* The document of an ontology model: its entity types by their ids, each with its attributes, and the relations between
   them. It is what its model.did holds, in YAML, or in JSON where it holds that. */
import type { Noted } from '../../../../core/platform/notes/notes';

export interface Entity {
  name: string;
  /* attributes as "name: type", and which of them are required; where nobody said, the first two are */
  attrs: string[];
  req?: boolean[];
  /* its place in the diagram; one without a place stands under the others */
  x?: number;
  y?: number;
  /* the name of the model it is defined in, where it stands here for an entity type of another one */
  ext?: string;
}
export type OntologyRelation = [fromId: string, toId: string, label: string];
export interface OntologyDocument extends Noted {
  entities: Record<string, Entity>;
  relations: OntologyRelation[];
}
export const emptyOntology = (): OntologyDocument => ({ entities: {}, relations: [] });

/* the types of attribute that are offered; an attribute may be of any other, as "1 | 3" */
export const ATTRIBUTE_TYPES = [
  'text',
  'int',
  'decimal',
  'date',
  'datetime',
  'boolean',
  'enum',
  'geo',
  'kV',
  'A',
  'kVA',
  'EUR',
] as const;
