/* Diagram: graph views. A view shows what its query finds in the knowledge graph it is in. A node that is clicked shows
   in the Properties as the graph has it; the graph itself is where it is changed. */
import { h, type VNode } from 'preact';
import type { GraphViewDocument } from '../tools-document';
import { GraphView } from './tools-view.tsx';
import { host } from '../../../../client/common/tool/host';
import { type Shown, toolBy, type Tool } from '../../../../client/common/tool/kit';
/* what the tools of a knowledge graph share, from the graph's folder, which this tool is made of */
import * as graph from '../../data-knowledge-graph/client/tools-shared';

export const view: Tool = toolBy(() =>
  host.documents.editor<GraphViewDocument>({
    View: (shown: Shown<GraphViewDocument>): VNode => {
      const read = graph.asked(shown.item, shown.doc?.query ?? '');
      return 'waits' in read ? read.waits : (h(GraphView, { ...shown, graph: read.graph, found: read.found }) as VNode);
    },
    empty: () => ({ query: '' }),
    sheet: (_doc, element, sheets) =>
      element.startsWith('n.') ? graph.readSheet(sheets.item, element.slice(2)) : null,
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'graph'] as const;
