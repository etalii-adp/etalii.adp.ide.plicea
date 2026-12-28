/* A knowledge graph: the types its nodes are of, the relations it has between them, the nodes, and what relates them.
   The document of the knowledge graph designer (data-knowledge-graph), read by the tools made of it as well. */
export type GraphValue = string | number | boolean;
/* how the nodes of a part of the graph are laid out where it is drawn */
export type GraphLayout = 'layers' | 'rings' | 'web';
export interface GraphNodeKind {
  name: string;
  colour: string;
  /* what a node of the type says of itself, beside its name */
  properties: string[];
  /* the item that defines the type, such as an ontology model */
  link?: string | undefined;
}
export interface GraphRelationKind {
  name: string;
  /* the types of node it leads from and to */
  from: string;
  to: string;
}
export interface GraphNode {
  id: string;
  type: string;
  name: string;
  values?: Record<string, GraphValue>;
}
/* a relation between two nodes, by their ids */
export type GraphEdge = [from: string, relation: string, to: string];
export interface KnowledgeGraphDocument {
  types: GraphNodeKind[];
  relations: GraphRelationKind[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}
