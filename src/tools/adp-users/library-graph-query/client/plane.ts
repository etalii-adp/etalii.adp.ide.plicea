/* What the template plane.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { ReadGraph } from '../query';

/* how large the dot of a node is, from its middle, how far an arrow stops before it, and how long a relation is at
   least for its name to fit on it */
export const DOT = { radius: 11, gap: 4, named: 84 } as const;

/* a drawing with more relations than this names only those of the node that is marked */
export const NAMED = 36;

/* the types of a graph, as far as a drawing needs them: what each is called, and its colour */
export type Types = readonly { readonly name: string; readonly colour: string }[];

/* the types of a graph that some of its nodes are of, in the order the graph has them */
export const typesIn = (types: Types, graph: ReadGraph): Types =>
  types.filter(type => graph.nodes.some(node => node.type === type.name));

export const colourOf = (types: Types, type: string): string => types.find(one => one.name === type)?.colour ?? 'muted';
