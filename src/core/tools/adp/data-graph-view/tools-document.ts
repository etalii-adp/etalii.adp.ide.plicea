/* Diagram of a graph view: the query that says which nodes of the knowledge graph it shows, how they are laid out, and
   where a person put the ones that were moved, by their ids */
import type { GraphLayout } from '../_lib/graph-query/graph';

export interface GraphViewDocument {
  query: string;
  layout?: GraphLayout;
  places?: Record<string, { x: number; y: number }>;
}
