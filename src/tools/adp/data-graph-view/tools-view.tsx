/* What a graph view looks like: over the drawing the query that says what it shows, with how the nodes are laid out
   beside it, the drawing of what the query finds in the knowledge graph the view is in, and beside the breadcrumbs the
   types that show. */
import type { VNode } from 'preact';
import type { DeepReadonly } from '../../../common/ide/types';
import type { Shown } from '../../../common/ide/tools/shared';
import { LevelHead, Side, Surface } from '../../../common/ide/tools/shared.tsx';
import type { KnowledgeGraphDocument } from '../data-knowledge-graph/tools-document';
import { Legend, Plane, typesIn } from '../../../common/ide/tools/graph.tsx';
import { partOf, type Found } from '../../../common/ide/tools/graph-query';
import type { GraphLayout, GraphViewDocument } from './tools-document';

/* what each way of laying a graph out is called */
export const LAYOUTS: readonly (readonly [GraphLayout, string])[] = [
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

export const GraphView = ({ item, doc, graph, found, picked, pick, locked, change, up }: ViewShown): VNode => {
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
        <LevelHead name={item.name} up={up} />
        <Surface of={item.id}>
          {graph && part && !says ? (
            <Plane
              graph={part}
              types={graph.types}
              layout={layout}
              moved={doc?.places}
              picked={picked.startsWith('n.') ? picked.slice(2) : ''}
              pick={id => pick(`n.${id}`)}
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
            />
          ) : (
            <div class={'hint' + (found && 'error' in found ? ' kg-wrong' : '')}>{says}</div>
          )}
        </Surface>
      </div>
    </div>
  );
};
