/* What the editor of a graph query looks like: the text of the query, highlighted as it is typed, and under it what the
   query found in the knowledge graph it is in when it was last run, as a table or as a drawing, as the row of views says. What runs it is
   beside the breadcrumbs. */
import type { VNode } from 'preact';
import { LevelHead, Side, Surface } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { Plane } from '../../../../libraries/library-graph-query/0.0.1/client/public';
import { viewWith, type QueryShown, useGraphQuery } from './opened';

export const GraphQuery = (props: QueryShown): VNode => {
  const { type, text, shows, run, marked, part, says, item, graph, found, lines, pick, locked, up } =
    useGraphQuery(props);

  return (
    <div class="tool">
      <Side>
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
          onInput={event => {
            type(event.currentTarget.value);
          }}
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
          <LevelHead up={up} />
          <Surface
            of={item.id}
            unpick={() => {
              pick('');
            }}
          >
            {part.nodes.length ? (
              <Plane
                graph={part}
                types={graph.types}
                layout="web"
                picked={marked}
                pick={id => {
                  pick(`n.${id}`);
                }}
              />
            ) : (
              <div class="hint">The query finds nothing in the knowledge graph.</div>
            )}
          </Surface>
        </div>
      ) : found && 'rows' in found ? (
        <div class="scroll kg-found">
          <table class="grid sheet-lines" id="kg-rows">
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
                      onClick={() => {
                        if (cell.node) {
                          pick(`n.${cell.node}`);
                        }
                      }}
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

/* the tool, drawn with this template */
export const view = viewWith({ GraphQuery });
