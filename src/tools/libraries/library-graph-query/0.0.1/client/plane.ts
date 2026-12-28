/* What the template plane.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { ReadGraph } from '../find';
import type { GraphLayout } from '../graph';
import { place } from '../layout';

/* how large the dot of a node is, from its middle, how far an arrow stops before it, and how long a relation is at
   least for its name to fit on it */
export const DOT = { radius: 11, gap: 4, named: 84 } as const;

/* a drawing with more relations than this names only those of the node that is marked */
export const NAMED = 36;

/* the types of a graph, as far as a drawing needs them: what each is called, and its colour */
export type Types = ReadonlyArray<{ readonly name: string; readonly colour: string }>;

/* the types of a graph that some of its nodes are of, in the order the graph has them */
export const typesIn = (types: Types, graph: ReadGraph): Types =>
  types.filter(type => graph.nodes.some(node => node.type === type.name));

export const colourOf = (types: Types, type: string): string => types.find(one => one.name === type)?.colour ?? 'muted';

/* what Plane is drawn with (usePlane) */
export interface DrawnPlane {
  at: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
  named: boolean;
  graph: ReadGraph;
  types: Types;
  picked: string;
  pick: (id: string) => void;
  move: ((id: string, to: { x: number; y: number }) => void) | undefined;
}

/* what Plane shows and what its events do, worked out before it is drawn */
export function usePlane({
  graph,
  types,
  layout,
  moved,
  picked,
  pick,
  move,
}: {
  graph: ReadGraph;
  types: Types;
  layout: GraphLayout;
  moved?: Readonly<Record<string, { x: number; y: number }>> | undefined;
  picked: string;
  pick: (id: string) => void;
  move?: ((id: string, to: { x: number; y: number }) => void) | undefined;
}): DrawnPlane {
  const { at, width, height } = place(
    graph.nodes.map(node => node.id),
    graph.edges.map(([from, , to]) => [from, to]),
    layout,
    moved,
  );
  const named = graph.edges.length <= NAMED;
  return { at, width, height, named, graph, types, picked, pick, move };
}
