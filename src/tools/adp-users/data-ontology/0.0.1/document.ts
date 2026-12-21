/* Diagram of an ontology model: what each of its entity types holds, by the id of the entity type's item, and the
   relations between them */
export interface EntityContent {
  /* attributes as "name: type", and which of them are required */
  attrs: string[];
  req?: boolean[];
  /* its place in the diagram */
  x?: number;
  y?: number;
  /* the model it is defined in, when it is a reference */
  ext?: string;
}
export interface OntologyDocument {
  entities: Record<string, EntityContent>;
  relations: Array<[fromId: string, toId: string, label: string]>;
}
