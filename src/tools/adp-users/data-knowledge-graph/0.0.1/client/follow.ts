/* Where the types, the relation types and the relations of a graph are once somebody else changed it: they are named by
   their places, and known again by what they say; a node is named by its id. */
import { followWords } from '../../../../../core/client/common/tool/kit';
import type { KnowledgeGraphDocument } from '../document';

export const followElements = followWords<KnowledgeGraphDocument>(doc => [
  ...doc.types.map(({ name }, at) => [`t.${at}`, `type ${name}`] as const),
  ...doc.relations.map(({ name }, at) => [`r.${at}`, `relation ${name}`] as const),
  ...doc.edges.map((edge, at) => [`e.${at}`, `edge ${edge.join(' ')}`, true] as const),
]);
