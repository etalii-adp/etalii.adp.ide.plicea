/* What a part of a knowledge graph looks like as a drawing: a dot for each node in the colour of its type, with its
   name under it, and an arrow for each relation with what it is called. The graph view draws what its query finds with
   it, and the graph query what was found. */
import type { VNode } from 'preact';
import type { GraphLayout } from '../types';
import { place } from './graph-layout';
import type { ReadGraph } from './graph-query';
import { drag } from '../../tool/parts';
import { Arrow } from './shared.tsx';

/* how large the dot of a node is, from its middle, how far an arrow stops before it, and how long a relation is at
   least for its name to fit on it */
const DOT = { radius: 11, gap: 4, named: 84 } as const;
/* a drawing with more relations than this names only those of the node that is marked */
const NAMED = 36;

/* the types of a graph, as far as a drawing needs them: what each is called, and its colour */
type Types = readonly { readonly name: string; readonly colour: string }[];
/* the types of a graph that some of its nodes are of, in the order the graph has them */
export const typesIn = (types: Types, graph: ReadGraph): Types =>
  types.filter(type => graph.nodes.some(node => node.type === type.name));
export const colourOf = (types: Types, type: string): string => types.find(one => one.name === type)?.colour ?? 'muted';

/* The types of what a drawing shows, each with its colour, for beside the breadcrumbs. */
export const Legend = ({ types }: { types: Types }): VNode => (
  <span class="km-legend hide-s">
    {types.map(type => (
      <span key={type.name}>
        <span class={'sq km-dot c-' + type.colour}></span>
        {type.name}
      </span>
    ))}
  </span>
);

/* picked is the node that is marked, by its id, and pick gets the one that was clicked. moved is where a person put
   nodes, and move is told where one was dragged to; without it the nodes stay where they are. */
export const Plane = ({
  graph,
  types,
  layout,
  moved,
  picked,
  pick,
  move,
}: {
  graph: ReadGraph;
  types: Types;
  layout: GraphLayout;
  moved?: Readonly<Record<string, { x: number; y: number }>>;
  picked: string;
  pick: (id: string) => void;
  move?: (id: string, to: { x: number; y: number }) => void;
}): VNode => {
  const { at, width, height } = place(
    graph.nodes.map(node => node.id),
    graph.edges.map(([from, , to]) => [from, to]),
    layout,
    moved,
  );
  const named = graph.edges.length <= NAMED;
  return (
    <div class="dg kg-plane" style={`width:${width}px;height:${height}px`}>
      <svg>
        <Arrow />
        {graph.edges.map(([from, relation, to], i) => {
          const a = at.get(from);
          const b = at.get(to);
          if (!a || !b || from === to) return '';
          const far = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
          const [ux, uy] = [(b.x - a.x) / far, (b.y - a.y) / far];
          const of = picked === from || picked === to;
          return (
            <g key={i} class={of ? 'on' : ''} data-rel={`${from}>${to}`}>
              <line
                marker-end="url(#ar)"
                x1={a.x + ux * DOT.radius}
                y1={a.y + uy * DOT.radius}
                x2={b.x - ux * (DOT.radius + DOT.gap)}
                y2={b.y - uy * (DOT.radius + DOT.gap)}
              />
              {of || (named && far >= DOT.named) ? (
                <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} text-anchor="middle">
                  {relation}
                </text>
              ) : (
                ''
              )}
            </g>
          );
        })}
      </svg>
      {graph.nodes.map(node => {
        const point = at.get(node.id) ?? { x: 0, y: 0 };
        return (
          <button
            key={node.id}
            class={'kg-node c-' + colourOf(types, node.type) + (picked === node.id ? ' on' : '')}
            data-el={`n.${node.id}`}
            title={`${node.type}: ${node.name}`}
            style={`left:${point.x}px;top:${point.y}px`}
            onClick={() => pick(node.id)}
            onPointerDown={
              move && (event => drag(event, (dx, dy) => move(node.id, { x: point.x + dx, y: point.y + dy })))
            }
          >
            <span class="kg-dot"></span>
            <span class="kg-name">{node.name}</span>
          </button>
        );
      })}
    </div>
  );
};
