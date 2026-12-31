/* What a part of a knowledge graph looks like as a drawing: a dot for each node in the color of its type, with its
   name under it, and an arrow for each relation with what it is called. The graph view draws what its query finds with
   it, and the graph query what was found. */
import type { ComponentChildren, VNode } from 'preact';
import type { GraphLayout } from '../graph';
import type { ReadGraph } from '../find';
import { Arrow, drag } from '../../../../../core/client/portal/tool/kit';
import { DOT, type Types, colorOf, usePlane } from './plane';

/* The types of what a drawing shows, each with its color, for beside the breadcrumbs. */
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
   nodes, and move is told where one was dragged to; without it the nodes stay where they are. children are drawn over
   the nodes, as the notes of a view are. */
export const Plane = (props: {
  graph: ReadGraph;
  types: Types;
  layout: GraphLayout;
  moved?: Readonly<Record<string, { x: number; y: number }>> | undefined;
  picked: string;
  pick: (id: string) => void;
  move?: ((id: string, to: { x: number; y: number }) => void) | undefined;
  children?: ComponentChildren;
}): VNode => {
  const { at, width, height, named, graph, types, picked, pick, move } = usePlane(props);

  return (
    <div class="dg kg-plane" style={`width:${width}px;height:${height}px`}>
      <svg>
        <Arrow />
        {graph.edges.map(([from, relation, to], i) => {
          const a = at.get(from);
          const b = at.get(to);
          if (!a || !b || from === to) {
            return '';
          }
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
            class={'kg-node c-' + colorOf(types, node.type) + (picked === node.id ? ' on' : '')}
            data-el={`n.${node.id}`}
            title={`${node.type}: ${node.name}`}
            style={`left:${point.x}px;top:${point.y}px`}
            onClick={() => {
              pick(node.id);
            }}
            onPointerDown={
              move &&
              (event => {
                drag(event, (dx, dy) => {
                  move(node.id, { x: point.x + dx, y: point.y + dy });
                });
              })
            }
          >
            <span class="kg-dot"></span>
            <span class="kg-name">{node.name}</span>
          </button>
        );
      })}
      {props.children}
    </div>
  );
};
