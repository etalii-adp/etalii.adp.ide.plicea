/* What the editor of a graph query looks like: the text of the query, highlighted as it is typed, and under it what the
   query found in the knowledge graph it is in when it was last run, as a table or as a drawing. What runs it, and the
   choice between the two, are beside the breadcrumbs. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../common/icons.tsx';
import type { DeepReadonly } from '../../../ide/types';
import type { Shown } from '../../../ide/tools/shared';
import { Side, Surface } from '../../../ide/tools/shared.tsx';
import type { KnowledgeGraphDocument } from '../data-knowledge-graph/tools-document';
import { Plane } from '../../../ide/tools/graph.tsx';
import { partOf, type Found } from '../../../ide/tools/graph-query';
import type { GraphQueryDocument } from './tools-document';

/* graph is the knowledge graph the query is in, null when it is in none; found is what the text that was last run
   finds there, or what is wrong with it; lines highlights a text as the lines of the editor */
export interface QueryShown extends Shown<GraphQueryDocument> {
  graph: DeepReadonly<KnowledgeGraphDocument> | null;
  found: Found | { error: string } | null;
  lines: (text: string) => string;
}

export const GraphQuery = ({ item, doc, graph, found, lines, picked, pick, locked, change }: QueryShown): VNode => {
  const ran = doc?.text ?? '';
  /* what is typed and not run yet; nothing of that kind when it is what was run */
  const [typed, type] = useState<string | null>(null);
  const text = typed ?? ran;
  const shows = doc?.shows ?? 'table';
  const run = (): void => {
    type(null);
    if (text !== ran) void change(doc => void (doc.text = text), '');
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
  return (
    <div class="tool">
      <Side>
        <span class="seg" id="kg-shows">
          {(['table', 'graph'] as const).map(name => (
            <button
              key={name}
              class={shows === name ? 'on' : ''}
              data-shows={name}
              onClick={() => locked || void change(doc => void (doc.shows = name))}
            >
              {name === 'table' ? 'Table' : 'Graph'}
            </button>
          ))}
        </span>
        <button class="btn pri" id="kg-run" title="Run the query (Ctrl+Enter)" disabled={locked} onClick={run}>
          {ico('play')}
          Run
        </button>
      </Side>
      <div class="kg-text">
        <div class="code" aria-hidden="true" dangerouslySetInnerHTML={{ __html: lines(text || ' ') }} />
        <textarea
          id="kg-typed"
          aria-label="The text of this query"
          spellcheck={false}
          autocapitalize="off"
          readOnly={locked}
          value={text}
          onInput={event => type(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              run();
            }
          }}
        />
      </div>
      {says ? (
        <div class="kg-found">
          <div class={'hint' + (found && 'error' in found ? ' kg-wrong' : '')}>{says}</div>
        </div>
      ) : shows === 'graph' && graph && part ? (
        <div class="tbody kg-found">
          <Surface of={item.id}>
            {part.nodes.length ? (
              <Plane graph={part} types={graph.types} layout="web" picked={marked} pick={id => pick(`n.${id}`)} />
            ) : (
              <div class="hint">The query finds nothing in the knowledge graph.</div>
            )}
          </Surface>
        </div>
      ) : found && 'rows' in found ? (
        <div class="scroll kg-found">
          <table class="grid kg-sheet" id="kg-rows">
            <thead>
              <tr>
                {found.columns.map(column => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td
                      key={j}
                      class={
                        (typeof cell.value === 'number' ? 'num' : '') +
                        (cell.node ? ' clk' : '') +
                        (cell.node && cell.node === marked ? ' on' : '')
                      }
                      onClick={() => cell.node && pick(`n.${cell.node}`)}
                    >
                      {String(cell.value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        ''
      )}
    </div>
  );
};
