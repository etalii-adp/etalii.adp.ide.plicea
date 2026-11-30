/* What the diagram of a dependency graph looks like: what needs nothing at the top, and everything else under what it
   needs, with an arrow from what is needed to what needs it. */
import type { VNode } from 'preact';
import type { DeepReadonly } from '../../../ide/types';
import type { Shown } from '../../../ide/tools/shared';
import { Arrow, Leads, Nothing, ToolBar } from '../../../ide/tools/shared.tsx';
import type { DependencyDocument, DependencyState } from './tools-document';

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

export const Dependencies = ({ item, doc, picked, pick, named, open }: Shown<DependencyDocument>): VNode => {
  if (!doc?.nodes.length)
    return <Nothing item={item} says="This dependency graph has no nodes yet. The Toolbox adds one." />;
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
  const done = doc.nodes.filter(node => node.state === 'done').length;
  const blocked = doc.nodes.filter(node => node.state === 'blocked').length;
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${doc.nodes.length} nodes, ${doc.edges.length} dependencies · ${done} done${blocked ? `, ${blocked} blocked` : ''}`}</span>
        <span class="hide-s">· An arrow leads down from what is needed to what needs it</span>
      </ToolBar>
      <div class="tbody">
        <div class="surf" style="display:flex">
          <div
            class="dg km-deps"
            style={`width:${GRID.margin * 2 + (most - 1) * GRID.column + GRID.width}px;height:${GRID.margin * 2 + (count - 1) * GRID.row + GRID.height}px;flex:none`}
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
                  <Leads to={named(node.link)} open={open} short />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
