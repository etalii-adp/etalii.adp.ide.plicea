/* Diagram: graph views. A view shows what its query finds in the knowledge graph it is in. A node that is clicked shows
   in the Properties as the graph has it; the graph itself is where it is changed. */
import { h, type VNode } from 'preact';
import { editor, type Shown } from '../../../common/ide/tools/shared';
import { asked, readSheet } from '../../../common/ide/tools/graph';
import type { GraphViewDocument } from './tools-document';
import { GraphView } from './tools-view.tsx';

export const view = editor<GraphViewDocument>({
  View: (shown: Shown<GraphViewDocument>): VNode => {
    const read = asked(shown.item, shown.doc?.query ?? '');
    return 'waits' in read ? read.waits : (h(GraphView, { ...shown, graph: read.graph, found: read.found }) as VNode);
  },
  empty: () => ({ query: '' }),
  sheet: (_doc, element, sheets) => (element.startsWith('n.') ? readSheet(sheets.item, element.slice(2)) : null),
});

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'graph'] as const;
