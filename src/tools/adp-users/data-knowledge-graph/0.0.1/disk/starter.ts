/* What a new knowledge graph starts with: a small graph that shows what the tool is for, which a person makes their
   own. */
import type { KnowledgeGraphDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): KnowledgeGraphDocument =>
  withShortGuids<KnowledgeGraphDocument>(
    {
      types: [
        { name: 'Person', colour: 'blue', properties: ['role'] },
        { name: 'Team', colour: 'green', properties: [] },
        { name: 'Topic', colour: 'orange', properties: [] },
      ],
      relations: [
        { name: 'memberOf', from: 'Person', to: 'Team' },
        { name: 'knows', from: 'Person', to: 'Topic' },
      ],
      nodes: [
        { id: 'n1', type: 'Person', name: 'First person', values: { role: 'Lead' } },
        { id: 'n2', type: 'Person', name: 'Second person' },
        { id: 'n3', type: 'Team', name: 'A team' },
        { id: 'n4', type: 'Topic', name: 'A topic' },
      ],
      edges: [
        ['n1', 'memberOf', 'n3'],
        ['n2', 'memberOf', 'n3'],
        ['n1', 'knows', 'n4'],
      ],
    },
    ['n1', 'n2', 'n3', 'n4'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: no type, relation, node or edge. */
export const newEmptyFile = (): KnowledgeGraphDocument => ({ types: [], relations: [], nodes: [], edges: [] });
