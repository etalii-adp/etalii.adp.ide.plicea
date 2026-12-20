/* What a new ontology model starts with: no entity types, and no relations between them. */
import type { OntologyDocument } from '../document';

export const newExampleFile = (): OntologyDocument => ({ entities: {}, relations: [] });

/* what a new one starts with where the agent adds it: nothing either way */
export const newEmptyFile = newExampleFile;
