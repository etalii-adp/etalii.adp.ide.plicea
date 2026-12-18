/* Editor: graph queries. A query is run on the knowledge graph it is in, and shows what it finds. A node of what was
   found that is clicked shows in the Properties as the graph has it. */
import { h, type VNode } from 'preact';
import type { GraphQueryDocument } from '../document';
import { language } from './language';
import {
  type KeptView,
  type Shown,
  toolBy,
  type Tool,
  type DeepReadonly,
} from '../../../../core/client/common/tool/kit';
import { graph } from '../../data-knowledge-graph/client/public';
import { highlight } from '../../../base/library-designers/client/public';
import type { KnowledgeGraphDocument, Found } from '../../library-graph-query/public';

const lines = (text: string): string => highlight(text, language);

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ GraphQuery }: { GraphQuery: (props: QueryShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<GraphQueryDocument>({
      View: (shown: Shown<GraphQueryDocument>): VNode => {
        const read = graph.asked(host, shown.item, shown.doc?.text ?? '');
        return 'waits' in read
          ? read.waits
          : (h(GraphQuery, { ...shown, graph: read.graph, found: read.found, lines }) as VNode);
      },
      empty: () => ({ text: '' }),
      sheet: (_doc, element, sheets) =>
        element.startsWith('n.') ? graph.readSheet(host, sheets.item, element.slice(2)) : null,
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

/* graph is the knowledge graph the query is in, null when it is in none; found is what the text that was last run
   finds there, or what is wrong with it; lines highlights a text as the lines of the editor */
export interface QueryShown extends Shown<GraphQueryDocument> {
  graph: DeepReadonly<KnowledgeGraphDocument> | null;
  found: Found | { error: string } | null;
  lines: (text: string) => string;
}
