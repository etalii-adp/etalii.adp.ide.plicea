/* What a new ontology model starts with: no entity types, and no relations between them. */
import type { OntologyDocument } from '../../../../../client/tools/adp/data-ontology/tools-document';

export const starter = (): OntologyDocument => ({ entities: {}, relations: [] });
