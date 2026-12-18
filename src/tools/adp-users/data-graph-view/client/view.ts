/* Diagram: graph views. A view shows what its query finds in the knowledge graph it is in. A node that is clicked shows
   in the Properties as the graph has it; the graph itself is where it is changed. */
import { h, type VNode } from 'preact';
import type { GraphViewDocument } from '../document';
import { type Shown, toolBy, type Tool, type DeepReadonly } from '../../../../core/client/common/tool/kit';
import { graph } from '../../data-knowledge-graph/client/public';
import type { GraphLayout, KnowledgeGraphDocument, Found } from '../../library-graph-query/public';

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ GraphView }: { GraphView: (props: ViewShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<GraphViewDocument>({
      View: (shown: Shown<GraphViewDocument>): VNode => {
        const read = graph.asked(host, shown.item, shown.doc?.query ?? '');
        return 'waits' in read
          ? read.waits
          : (h(GraphView, { ...shown, graph: read.graph, found: read.found }) as VNode);
      },
      empty: () => ({ query: '' }),
      sheet: (_doc, element, sheets) =>
        element.startsWith('n.') ? graph.readSheet(host, sheets.item, element.slice(2)) : null,
    }),
  );

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'graph'] as const;

/* what each way of laying a graph out is called */
export const LAYOUTS: readonly (readonly [GraphLayout, string])[] = [
  ['layers', 'Layers'],
  ['rings', 'Rings'],
  ['web', 'Web'],
];

/* graph is the knowledge graph the view is in, null when it is in none; found is what its query finds there, or what
   is wrong with the query, and null for a view that asks nothing yet */
export interface ViewShown extends Shown<GraphViewDocument> {
  graph: DeepReadonly<KnowledgeGraphDocument> | null;
  found: Found | { error: string } | null;
}
