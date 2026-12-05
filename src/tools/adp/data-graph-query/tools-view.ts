/* Editor: graph queries. A query is run on the knowledge graph it is in, and shows what it finds. A node of what was
   found that is clicked shows in the Properties as the graph has it. */
import { h, type VNode } from 'preact';
import { highlight } from '../../../common/ide/tools/code';
import { editor, type KeptView, type Shown } from '../../../common/ide/tools/shared';
import { asked, readSheet } from '../../../common/ide/tools/graph';
import type { GraphQueryDocument } from './tools-document';
import { language } from './tools-language';
import { GraphQuery } from './tools-view.tsx';

const lines = (text: string): string => highlight(text, language);

export const view = editor<GraphQueryDocument>({
  View: (shown: Shown<GraphQueryDocument>): VNode => {
    const read = asked(shown.item, shown.doc?.text ?? '');
    return 'waits' in read
      ? read.waits
      : (h(GraphQuery, { ...shown, graph: read.graph, found: read.found, lines }) as VNode);
  },
  empty: () => ({ text: '' }),
  sheet: (_doc, element, sheets) => (element.startsWith('n.') ? readSheet(sheets.item, element.slice(2)) : null),
});

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'graph', 'table'] as const;
/* whether what it finds shows as a table or as a graph is kept in the query itself */
export const kept: KeptView<GraphQueryDocument> = {
  among: ['graph', 'table'],
  of: doc => doc?.shows ?? 'table',
  set: (doc, view) => void (doc.shows = view === 'graph' ? 'graph' : 'table'),
  empty: () => ({ text: '' }),
};
