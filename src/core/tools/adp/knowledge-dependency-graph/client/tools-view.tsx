/* What the diagram of a dependency graph looks like: what needs nothing at the top, and everything else under what it
   needs, with an arrow from what is needed to what needs it. */
import type { VNode } from 'preact';
import type { DependencyDocument, DependencyState } from '../tools-document';
import {
  Arrow,
  Leads,
  LevelHead,
  Nothing,
  Surface,
  type DeepReadonly,
  type Shown,
} from '../../../../client/common/tool/kit';

/* what each state is called, and its colour */
export const STATES: Record<DependencyState, { label: string; colour: string }> = {
  done: { label: 'Done', colour: 'green' },
  doing: { label: 'In progress', colour: 'blue' },
  blocked: { label: 'Blocked', colour: 'red' },
  todo: { label: 'To do', colour: 'muted' },
};
/* how large a node is, how far the places are apart, and the margin around them */
const GRID = { width: 190, height: 46, column: 220, row: 82, margin: 24 } as const;

/* The row each node is in: one under the lowest of what it needs. A node that needs itself in the end is left where
   that is found out. */
export function rowsOf(doc: DeepReadonly<DependencyDocument>): number[] {
  const known = new Map<number, number>();
  const row = (node: number, seen: number[]): number => {
    const before = known.get(node);
    if (before !== undefined) return before;
    if (seen.includes(node)) return 0;
    const needs = doc.edges.filter(edge => edge[0] === node && doc.nodes[edge[1]]).map(edge => edge[1]);
    const at = needs.length ? Math.max(...needs.map(other => row(other, [...seen, node]))) + 1 : 0;
    known.set(node, at);
    return at;
  };
  return doc.nodes.map((_, node) => row(node, []));
}

/* an arrow down, from under one node to over another */
const down = (x1: number, y1: number, x2: number, y2: number): string =>
  `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`;

export const Dependencies = ({ host, item, doc, picked, pick, named, open, up }: Shown<DependencyDocument>): VNode => {
  if (!doc?.nodes.length)
    return (
      <Nothing says="This dependency graph has no nodes yet. The Toolbox adds one.">
        <LevelHead up={up} />
      </Nothing>
    );
  /* what is needed first is at the top, and what needs it under it; the nodes of a row are in the middle */
  const rows = rowsOf(doc);
  const count = Math.max(...rows) + 1;
  const inRow = Array.from({ length: count }, (_, row) =>
    doc.nodes.map((_, node) => node).filter(node => rows[node] === row),
  );
  const most = Math.max(...inRow.map(list => list.length));
  const x = (node: number): number => {
    const list = inRow[rows[node]];
    return GRID.margin + ((most - list.length) * GRID.column) / 2 + list.indexOf(node) * GRID.column;
  };
  const y = (node: number): number => GRID.margin + rows[node] * GRID.row;
  return (
    <div class="tool">
      <div class="tbody">
        <LevelHead up={up} />
        <Surface of={item.id}>
          <div
            class="dg km-deps"
            style={`width:${GRID.margin * 2 + (most - 1) * GRID.column + GRID.width}px;height:${GRID.margin * 2 + (count - 1) * GRID.row + GRID.height}px`}
          >
            <svg>
              <Arrow />
              {doc.edges.map(([node, needs], i) =>
                doc.nodes[node] && doc.nodes[needs] ? (
                  <path
                    key={i}
                    marker-end="url(#ar)"
                    d={down(x(needs) + GRID.width / 2, y(needs) + GRID.height, x(node) + GRID.width / 2, y(node) - 3)}
                  />
                ) : (
                  ''
                ),
              )}
            </svg>
            {doc.nodes.map((node, i) => {
              const state = STATES[node.state ?? 'todo'];
              return (
                <div
                  key={i}
                  class="kx"
                  style={`left:${x(i)}px;top:${y(i)}px;width:${GRID.width}px;height:${GRID.height}px`}
                >
                  <button
                    class={'kn km-dep ' + (node.state ?? 'todo') + (picked === String(i) ? ' on' : '')}
                    data-el={i}
                    onClick={() => pick(String(i))}
                  >
                    <small>
                      <span class={'sq c-' + state.colour}></span>
                      {state.label}
                      {node.owner ? ` · ${node.owner}` : ''}
                    </small>
                    <span>{node.name}</span>
                  </button>
                  <Leads host={host} to={named(node.link)} open={open} short />
                </div>
              );
            })}
          </div>
        </Surface>
      </div>
    </div>
  );
};

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
export const Thumb = () => (
  <>
    <rect x="4" y="4" width="44" height="13" rx="3" />
    <rect x="4" y="25" width="44" height="13" rx="3" />
    <rect x="74" y="14" width="44" height="13" rx="3" />
    <rect x="144" y="14" width="44" height="13" rx="3" />
    <path d="M48 10c14 0 12 10 26 10M48 32c14 0 12-11 26-11M118 20h26" />
  </>
);
