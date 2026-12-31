/* Diagram of a graph view: the query that says which nodes of the knowledge graph it shows, how they are laid out, and
   where a person put the ones that were moved, by their ids; and the free notes beside them */
import type { Noted } from '../../../../core/platform/notes/notes';
import type { GraphLayout } from '../../../libraries/library-graph-query/0.0.1/public';

export interface GraphViewDocument extends Noted {
  query: string;
  layout?: GraphLayout | undefined;
  places?: Record<string, { x: number; y: number }> | undefined;
}
