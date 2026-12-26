/* Editor: graph queries. A query is run on the knowledge graph it is in, and shows what it finds. A node of what was
   found that is clicked shows in the Properties as the graph has it. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { ReadGraph } from '../../../../libraries/library-graph-query/0.0.1/public';
import type { Item } from '../../../../../core/client/common/tool/kit';
import { h, type VNode } from 'preact';
import type { GraphQueryDocument } from '../document';
import { language } from './language';
import {
  type KeptView,
  type Shown,
  toolBy,
  type Tool,
  type DeepReadonly,
} from '../../../../../core/client/common/tool/kit';
import { graph } from '../../../data-knowledge-graph/0.0.1/client/public';
import { highlight } from '../../../../base/library-designers/0.0.1/client/public';
import {
  type KnowledgeGraphDocument,
  type Found,
  partOf,
} from '../../../../libraries/library-graph-query/0.0.1/public';
import { useState } from 'preact/hooks';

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

/* what GraphQuery is drawn with (useGraphQuery) */
export interface DrawnGraphQuery {
  type: Dispatch<StateUpdater<string | null>>;
  text: string;
  shows: string;
  run: () => void;
  marked: string;
  part: ReadGraph | null;
  says: string;
  item: Item;
  graph: DeepReadonly<KnowledgeGraphDocument> | null;
  found: Found | { error: string } | null;
  lines: (text: string) => string;
  pick: (element: string) => void;
  locked: boolean;
  up: (() => void) | undefined;
}

/* what GraphQuery shows and what its events do, worked out before it is drawn */
export function useGraphQuery({
  item,
  doc,
  shows: way,
  graph,
  found,
  lines,
  picked,
  pick,
  locked,
  change,
  up,
}: QueryShown): DrawnGraphQuery {
  const ran = doc?.text ?? '';
  /* what is typed and not run yet; nothing of that kind when it is what was run */
  const [typed, type] = useState<string | null>(null);
  const text = typed ?? ran;
  const shows = way === 'graph' ? 'graph' : 'table';
  const run = (): void => {
    type(null);
    if (text !== ran) {
      void change(doc => void (doc.text = text), '');
    }
  };
  const marked = picked.startsWith('n.') ? picked.slice(2) : '';
  const part = graph && found && 'nodes' in found ? partOf(graph, found.nodes) : null;
  const says = !graph
    ? 'A graph query asks a knowledge graph. This one is in none.'
    : !found
      ? 'This query asks nothing yet. A query starts with MATCH.'
      : 'error' in found
        ? found.error
        : '';
  return { type, text, shows, run, marked, part, says, item, graph, found, lines, pick, locked, up };
}
