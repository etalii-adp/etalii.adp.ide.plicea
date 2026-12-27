/* What changes a knowledge graph beyond one of its keys, as its tables, the Properties and the agent do it. */
import type { GraphNode, KnowledgeGraphDocument } from '../document';
import { nth } from '../../../../../core/platform/present';

/* the colours the types of a graph get by turns */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

/* names a node type anew: everything that names the type goes on naming it */
export function renameType(doc: KnowledgeGraphDocument, at: number, name: string): void {
  const was = nth(doc.types, at).name;
  nth(doc.types, at).name = name;
  for (const node of doc.nodes) {
    if (node.type === was) {
      node.type = name;
    }
  }
  for (const relation of doc.relations) {
    if (relation.from === was) {
      relation.from = name;
    }
    if (relation.to === was) {
      relation.to = name;
    }
  }
}
/* takes a node type away, with the relation types that lead from it or to it */
export function removeType(doc: KnowledgeGraphDocument, at: number): void {
  const { name } = nth(doc.types.splice(at, 1), 0);
  doc.relations = doc.relations.filter(one => one.from !== name && one.to !== name);
}
/* names a relation type anew, and every relation of it */
export function renameRelation(doc: KnowledgeGraphDocument, at: number, name: string): void {
  const was = nth(doc.relations, at).name;
  nth(doc.relations, at).name = name;
  for (const edge of doc.edges) {
    if (edge[1] === was) {
      edge[1] = name;
    }
  }
}
/* takes a node away, with what it leads to and comes from */
export function removeNode(doc: KnowledgeGraphDocument, id: GraphNode['id']): void {
  doc.nodes = doc.nodes.filter(one => one.id !== id);
  doc.edges = doc.edges.filter(edge => edge[0] !== id && edge[2] !== id);
}
