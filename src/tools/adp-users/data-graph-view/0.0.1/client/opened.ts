/* Diagram: graph views. A view shows what its query finds in the knowledge graph it is in. A node that is clicked shows
   in the Properties as the graph has it; the graph itself is where it is changed. */
import type { ReadGraph } from '../../../../libraries/library-graph-query/0.0.1/public';
import type { Item } from '../../../../../core/client/portal/tool/kit';
import { h, type VNode } from 'preact';
import type { GraphViewDocument } from '../document';
import {
  type DeepReadonly,
  type MenuEntry,
  type Shown,
  type Tool,
  toolBy,
  useNotesHere,
} from '../../../../../core/client/portal/tool/kit';
import { graphAsked, readGraphSheet } from '../../../data-knowledge-graph/0.0.1/client/public';
import {
  type GraphLayout,
  type KnowledgeGraphDocument,
  type Found,
  partOf,
} from '../../../../libraries/library-graph-query/0.0.1/public';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({ GraphView }: { GraphView: (props: ViewShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<GraphViewDocument>({
      View: (shown: Shown<GraphViewDocument>): VNode => {
        const read = graphAsked(host, shown.item, shown.doc?.query ?? '');
        return 'waits' in read
          ? read.waits
          : (h(GraphView, { ...shown, graph: read.graph, found: read.found }) as VNode);
      },
      empty: () => ({ query: '' }),
      notes: true,
      sheet: (_doc, element, sheets) =>
        element.startsWith('n.') ? readGraphSheet(host, sheets.item, element.slice(2)) : null,
    }),
  );

/* what each way of laying a graph out is called */
export const LAYOUTS: ReadonlyArray<readonly [GraphLayout, string]> = [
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

/* what GraphView is drawn with (useGraphView) */
export interface DrawnGraphView {
  layout: GraphLayout;
  part: ReadGraph | null;
  says: string;
  /* whether the view has notes, which show where the query finds nothing too */
  noted: boolean;
  noteEntries: () => MenuEntry[];
  item: Item;
  doc: {
    readonly query: string;
    readonly layout?: GraphLayout | undefined;
    readonly places?: Readonly<Record<string, { readonly x: number; readonly y: number }>> | undefined;
  } | null;
  graph: DeepReadonly<KnowledgeGraphDocument> | null;
  found: Found | { error: string } | null;
  picked: string;
  pick: (element: string) => void;
  locked: boolean;
  change: (by: (doc: GraphViewDocument) => void, pick?: string | (() => string)) => Promise<void>;
  up: (() => void) | undefined;
}

/* what GraphView shows and what its events do, worked out before it is drawn */
export function useGraphView({ item, doc, graph, found, picked, pick, locked, change, up }: ViewShown): DrawnGraphView {
  const notes = useNotesHere();
  const layout = doc?.layout ?? 'layers';
  const part = graph && found && 'nodes' in found ? partOf(graph, found.nodes) : null;
  const says = !graph
    ? 'A graph view shows a part of a knowledge graph. This one is in none.'
    : !found
      ? 'This graph view asks nothing yet. Type a query over it, such as MATCH (a)-[]->(b).'
      : 'error' in found
        ? found.error
        : found.nodes.length
          ? ''
          : 'The query finds nothing in the knowledge graph.';
  const noted = !!notes?.notes.length;
  const noteEntries = (): MenuEntry[] => notes?.entries() ?? [];
  return { layout, part, says, noted, noteEntries, item, doc, graph, found, picked, pick, locked, change, up };
}
