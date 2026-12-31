/* Diagram of a dependency graph, as ADP's dependency graph has it (etalii.adp definitions/diagrams/dependency-graph.md):
   named nodes, each placed freely by its left edge (x) and on a row, and the dependencies between them. A dependency
   from one node to another says that the first depends on the second, and its arrowhead is at the second; it may say
   how in a few words. Nodes and dependencies are known by their ids, which every one has from where it is made, so
   that a dependency names its two nodes by them and the changes of several people are told apart while the graph is
   shared (spec 102). Beside what ADP's dependency graph keeps, a node may say how far it is (state) and who looks
   after it (owner), as Plicea's dependency graph did from the start. */

import type { Noted } from '../../../../core/platform/notes/notes';

/* how far a node is: done, being done, held up by something, or still to do */
export type DependencyState = 'done' | 'doing' | 'blocked' | 'todo';
export interface DependencyNode {
  id: string;
  label: string;
  /* its left edge, anywhere; and its row, a whole number, any of which several nodes share */
  x: number;
  row: number;
  link?: string | undefined;
  state?: DependencyState;
  owner?: string;
}
export interface DependencyRelation {
  id: string;
  /* the node that depends, and the one it depends on, by their ids */
  from: string;
  to: string;
  label?: string;
}
export interface DependencyDocument extends Noted {
  elements: DependencyNode[];
  relations: DependencyRelation[];
}

/* What a dependency graph of Plicea was before it was ADP's: its nodes stacked by what they need, and what each needs by
   the places of both in the list. A graph that still is is read as one of now (format/operations.ts, current). */
export interface EarlierDependencyDocument {
  nodes: Array<{ name: string; state?: DependencyState; owner?: string; link?: string }>;
  edges: Array<[node: number, needs: number]>;
}
