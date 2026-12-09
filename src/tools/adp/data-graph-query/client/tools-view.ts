/* Editor: graph queries. A query is run on the knowledge graph it is in, and shows what it finds. A node of what was
   found that is clicked shows in the Properties as the graph has it. */
import { h, type VNode } from 'preact';
import type { GraphQueryDocument } from '../tools-document';
import { language } from './tools-language';
import { GraphQuery } from './tools-view.tsx';
import { host } from '../../../../client/common/tool/host';
import { type KeptView, type Shown, toolBy, type Tool } from '../../../../client/common/tool/kit';
/* what the tools of a knowledge graph share, from the graph's folder, which this tool is made of */
import { graph } from '../../data-knowledge-graph/client/public';
import { highlight } from '../../../designers/code';

const lines = (text: string): string => highlight(text, language);

export const view: Tool = toolBy(() =>
  host.documents.editor<GraphQueryDocument>({
    View: (shown: Shown<GraphQueryDocument>): VNode => {
      const read = graph.asked(shown.item, shown.doc?.text ?? '');
      return 'waits' in read
        ? read.waits
        : (h(GraphQuery, { ...shown, graph: read.graph, found: read.found, lines }) as VNode);
    },
    empty: () => ({ text: '' }),
    sheet: (_doc, element, sheets) =>
      element.startsWith('n.') ? graph.readSheet(sheets.item, element.slice(2)) : null,
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'graph', 'table'] as const;
/* whether what it finds shows as a table or as a graph is kept in the query itself */
export const kept: KeptView<GraphQueryDocument> = {
  among: ['graph', 'table'],
  of: doc => doc?.shows ?? 'table',
  set: (doc, view) => void (doc.shows = view === 'graph' ? 'graph' : 'table'),
  empty: () => ({ text: '' }),
};
