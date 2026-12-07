/* Diagram of a dependency graph: what there is to do, and what each needs to be there first, by index */
export type DependencyState = 'done' | 'doing' | 'blocked' | 'todo';
export interface DependencyNode {
  name: string;
  state?: DependencyState;
  owner?: string;
  link?: string;
}
export interface DependencyDocument {
  nodes: DependencyNode[];
  edges: [node: number, needs: number][];
}
