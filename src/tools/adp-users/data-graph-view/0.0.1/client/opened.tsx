/* What a graph view looks like: over the drawing the query that says what it shows, with how the nodes are laid out
   beside it, the drawing of what the query finds in the knowledge graph the view is in, and beside the breadcrumbs the
   types that show. */
import type { VNode } from 'preact';
import { LevelHead, Notes, Side, Surface } from '../../../../../core/client/portal/tool/kit';
import { Legend, Plane, typesIn } from '../../../../libraries/library-graph-query/0.0.1/client/public';
import { viewWith, LAYOUTS, type ViewShown, useGraphView } from './opened';

export const GraphView = (props: ViewShown): VNode => {
  const { host } = props;
  const { layout, part, says, noted, noteEntries, item, doc, graph, found, picked, pick, locked, change, up } =
    useGraphView(props);
  const hint = <div class={'hint' + (found && 'error' in found ? ' kg-wrong' : '')}>{says}</div>;

  return (
    <div class="tool">
      <Side>{graph && part ? <Legend types={typesIn(graph.types, part)} /> : ''}</Side>
      <div class="tb kg-ask">
        <input
          class="in mono"
          id="kg-query"
          aria-label="The query of this view"
          placeholder="MATCH (a)-[]->(b)"
          spellcheck={false}
          disabled={locked}
          value={doc?.query ?? ''}
          onChange={event => {
            const query = event.currentTarget.value;
            void change(doc => void Object.assign(doc, { query, places: {} }));
          }}
        />
        <span class="seg" id="kg-layout">
          {LAYOUTS.map(([name, label]) => (
            <button
              key={name}
              class={layout === name ? 'on' : ''}
              data-layout={name}
              disabled={locked}
              onClick={() => void change(doc => void Object.assign(doc, { layout: name, places: {} }))}
            >
              {label}
            </button>
          ))}
        </span>
      </div>
      <div class="tbody">
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            pick('');
          }}
          menu={event => {
            host.shell.menu(noteEntries(), event.clientX, event.clientY);
          }}
        >
          {graph && part && !says ? (
            <Plane
              graph={part}
              types={graph.types}
              layout={layout}
              moved={doc?.places}
              picked={picked.startsWith('n.') ? picked.slice(2) : ''}
              pick={id => {
                pick(`n.${id}`);
              }}
              move={
                locked
                  ? undefined
                  : (id, to) =>
                      void change(doc => {
                        (doc.places ??= {})[id] = {
                          x: Math.max(16, Math.round(to.x)),
                          y: Math.max(16, Math.round(to.y)),
                        };
                      })
              }
            >
              <Notes />
            </Plane>
          ) : noted ? (
            <div class="dg kg-plane kg-bare">
              {hint}
              <Notes />
            </div>
          ) : (
            hint
          )}
        </Surface>
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ GraphView });
