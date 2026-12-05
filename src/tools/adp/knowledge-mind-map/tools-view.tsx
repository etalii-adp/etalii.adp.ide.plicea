/* What the diagram of a mind map looks like: the central topic in the middle, half of its branches to the right and
   half to the left, each in a colour of its own. */
import type { VNode } from 'preact';
import type { DeepReadonly } from '../../../common/ide/types';
import { curve, curveLeft, widthOf, type Shown } from '../../../common/ide/tools/shared';
import { Leads, LevelHead, middle, Nothing, Surface } from '../../../common/ide/tools/shared.tsx';
import type { MindMapDocument, MindNode } from './tools-document';

/* how high a node is, the room between two under each other, the room between a node and its branches, and the margin
   around the diagram */
const NODE = { height: 28, gap: 8, reach: 46, margin: 28 } as const;
/* the colours the main branches get, by turns */
const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'red', 'yellow'];

/* one node as it is drawn: where, how wide, in which colour, and on which side of the central topic */
interface Placed {
  path: string;
  node: DeepReadonly<MindNode>;
  x: number;
  y: number;
  width: number;
  colour: string;
  /* 1 to the right, -1 to the left, 0 for the central topic */
  side: number;
  from?: Placed;
}

const widthFor = (node: DeepReadonly<MindNode>, root = false): number =>
  widthOf(node.text, root ? 8 : 7.3, root ? 36 : 28, 260) + (node.link ? 26 : 0);
/* how high a node is with everything under it */
const tall = (node: DeepReadonly<MindNode>): number =>
  node.children?.length ? node.children.reduce((sum, child) => sum + tall(child), 0) : NODE.height + NODE.gap;

/* places a node and what is under it: its middle at a height, its near edge at x */
function place(
  node: DeepReadonly<MindNode>,
  path: string,
  edge: number,
  middle: number,
  side: number,
  colour: string,
  from: Placed,
  into: Placed[],
): void {
  const width = widthFor(node);
  const placed: Placed = {
    path,
    node,
    x: side > 0 ? edge : edge - width,
    y: middle - NODE.height / 2,
    width,
    colour,
    side,
    from,
  };
  into.push(placed);
  let top = middle - tall(node) / 2;
  (node.children ?? []).forEach((child, i) => {
    const height = tall(child);
    place(
      child,
      `${path}.${i}`,
      side > 0 ? placed.x + width + NODE.reach : placed.x - NODE.reach,
      top + height / 2,
      side,
      colour,
      placed,
      into,
    );
    top += height;
  });
}

/* every node of a mind map, placed */
export function laidOut(doc: DeepReadonly<MindMapDocument>): { nodes: Placed[]; width: number; height: number } {
  const branches = doc.root.children ?? [];
  const right = Math.ceil(branches.length / 2);
  const heightOf = (from: number, to: number): number =>
    branches.slice(from, to).reduce((sum, branch) => sum + tall(branch), 0);
  const height = Math.max(heightOf(0, right), heightOf(right, branches.length), NODE.height + 16);
  const rootWidth = widthFor(doc.root, true);
  const root: Placed = {
    path: 'r',
    node: doc.root,
    x: -rootWidth / 2,
    y: height / 2 - 18,
    width: rootWidth,
    colour: '',
    side: 0,
  };
  const nodes: Placed[] = [root];
  const side = (from: number, to: number, sign: number): void => {
    let top = (height - heightOf(from, to)) / 2;
    for (let i = from; i < to; i++) {
      const tallness = tall(branches[i]);
      place(
        branches[i],
        `r.${i}`,
        (sign * rootWidth) / 2 + sign * NODE.reach,
        top + tallness / 2,
        sign,
        COLOURS[i % COLOURS.length],
        root,
        nodes,
      );
      top += tallness;
    }
  };
  side(0, right, 1);
  side(right, branches.length, -1);
  const left = Math.min(...nodes.map(node => node.x));
  for (const node of nodes) {
    node.x += NODE.margin - left;
    node.y += NODE.margin;
  }
  return {
    nodes,
    width: Math.max(...nodes.map(node => node.x + node.width)) + NODE.margin,
    height: height + NODE.margin * 2,
  };
}

/* A mind map that is larger than its room opens with its middle in the middle, as every diagram does, and from side
   to side with its central topic there. It stays where a person scrolls it to after that. */
const centred = (surface: HTMLElement | null): void => {
  const topic = surface?.querySelector('[data-el="r"]');
  if (!surface || !topic || surface.dataset.middle) return;
  middle(surface);
  const [box, room] = [topic.getBoundingClientRect(), surface.getBoundingClientRect()];
  surface.scrollLeft += (box.left + box.right) / 2 - (room.left + room.right) / 2;
};

export const MindMap = ({ item, doc, picked, pick, named, open, up }: Shown<MindMapDocument>): VNode => {
  if (!doc?.root)
    return (
      <Nothing says="This mind map has no central topic yet.">
        <LevelHead name={item.name} up={up} />
      </Nothing>
    );
  const { nodes, width, height } = laidOut(doc);
  return (
    <div class="tool">
      <div class="tbody">
        <LevelHead name={item.name} up={up} />
        <Surface of={item.id} opens={centred}>
          <div class="dg km-mind" style={`width:${width}px;height:${height}px`}>
            <svg>
              {nodes.map(({ from, side, x, y, width: nodeWidth, colour, path }) =>
                from ? (
                  <path
                    key={path}
                    class={'c-' + colour}
                    d={
                      side > 0
                        ? curve(
                            from.side ? from.x + from.width : from.x + from.width / 2,
                            from.y + (from.side ? NODE.height : 36) / 2,
                            x,
                            y + NODE.height / 2,
                          )
                        : curveLeft(
                            from.side ? from.x : from.x + from.width / 2,
                            from.y + (from.side ? NODE.height : 36) / 2,
                            x + nodeWidth,
                            y + NODE.height / 2,
                          )
                    }
                  />
                ) : (
                  ''
                ),
              )}
            </svg>
            {nodes.map(({ path, node, x, y, width: nodeWidth, colour, side }) => (
              <div
                key={path}
                class={'kx' + (side ? ' c-' + colour : ' root')}
                style={`left:${x}px;top:${y}px;width:${nodeWidth}px;height:${side ? NODE.height : 36}px`}
              >
                <button
                  class={'kn' + (picked === path ? ' on' : '')}
                  data-el={path}
                  title={node.note ?? undefined}
                  onClick={() => pick(path)}
                >
                  <span>{node.text}</span>
                </button>
                <Leads to={named(node.link)} open={open} short />
              </div>
            ))}
          </div>
        </Surface>
      </div>
    </div>
  );
};
