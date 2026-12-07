/* An ontology model in the showcase's example data: one that nobody wrote yet holds nothing, and a model of the
   examples as the project has it now holds the entity types that are still there, and the relations between them. */
import type { OntologyDocument } from '../../../../../client/tools/adp/data-ontology/tools-document';
import type { ToolExample } from '../../../example';

export const example: ToolExample = {
  unwritten: () => JSON.stringify({ entities: {}, relations: [] } satisfies OntologyDocument),
  now(text, ask) {
    const model = JSON.parse(text) as OntologyDocument;
    return JSON.stringify({
      entities: Object.fromEntries(Object.entries(model.entities).filter(([id]) => ask.has(id))),
      relations: model.relations.filter(([from, to]) => ask.has(from) && ask.has(to)),
    } satisfies OntologyDocument);
  },
};
