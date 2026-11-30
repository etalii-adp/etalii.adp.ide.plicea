/* What a causal loop diagram looks like: the variables, a bent arrow from each cause to what it changes with a plus or
   a minus at its end and two strokes across it where the change comes late, and a mark in the middle of each loop. */
import type { VNode } from 'preact';
import type { DeepReadonly, Point } from '../../../ide/types';
import { drag, widthOf, type Shown } from '../../../ide/tools/shared';
import { Arrow, Leads, Nothing, ToolBar } from '../../../ide/tools/shared.tsx';
import type { CausalLoopDocument } from './tools-document';

/* how high a variable is, and the margin around the diagram */
const BOX = { height: 30, margin: 28 } as const;

/* one arrow as it is drawn: its path, where its sign goes, and the strokes of a change that comes late */
interface Drawn {
  d: string;
  sign: [x: number, y: number];
  late: string;
  /* how far its bend takes it: the point halfway along it */
  reach: [x: number, y: number];
}
/* a variable as it is drawn: its middle, and half its size */
interface Box extends Point {
  w: number;
  h: number;
}
/* The arrow between two boxes, each given by its middle and half its size: bent, from edge to edge. It bends around the
   loop it is part of: away from the mark of a loop that is nearest to it (around), and to its left where there is
   none. Two variables that change each other (both) are a loop by themselves: their arrows bend to their left, each
   away from the other, and further. */
function arrow(from: Box, to: Box, around: readonly Point[], both: boolean): Drawn {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const far = (point: Point): number => Math.hypot(point.x - middle.x, point.y - middle.y);
  const mark = both ? undefined : [...around].sort((a, b) => far(a) - far(b))[0];
  const side = mark && (mark.x - middle.x) * dy - (mark.y - middle.y) * dx > 0 ? -1 : 1;
  const by = side * (both ? 0.3 : 0.2);
  /* the point the arrow bends towards: off the straight line */
  const bend = { x: middle.x + dy * by, y: middle.y - dx * by };
  /* where the way from the middle of a box to a point leaves the box, with a little room */
  const leave = (box: Box, towards: Point, room: number): [number, number] => {
    const ux = towards.x - box.x;
    const uy = towards.y - box.y;
    const reach = Math.min(box.w / (Math.abs(ux) || 1e-6), box.h / (Math.abs(uy) || 1e-6));
    const length = Math.hypot(ux, uy) || 1;
    return [box.x + ux * reach + (ux / length) * room, box.y + uy * reach + (uy / length) * room];
  };
  const start = leave(from, bend, 2);
  const end = leave(to, bend, 5);
  const at = (t: number): [number, number] => [
    (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * bend.x + t ** 2 * end[0],
    (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * bend.y + t ** 2 * end[1],
  ];
  const along = (t: number): [number, number] => {
    const tx = 2 * (1 - t) * (bend.x - start[0]) + 2 * t * (end[0] - bend.x);
    const ty = 2 * (1 - t) * (bend.y - start[1]) + 2 * t * (end[1] - bend.y);
    const length = Math.hypot(tx, ty) || 1;
    return [tx / length, ty / length];
  };
  const near = at(0.8);
  const [nx, ny] = along(0.8);
  const half = at(0.5);
  const [mx, my] = along(0.5);
  const stroke = (shift: number): string => {
    const x = half[0] + mx * shift;
    const y = half[1] + my * shift;
    return `M${(x - my * 5).toFixed(1)} ${(y + mx * 5).toFixed(1)}L${(x + my * 5).toFixed(1)} ${(y - mx * 5).toFixed(1)}`;
  };
  return {
    d: `M${start[0].toFixed(1)} ${start[1].toFixed(1)}Q${bend.x.toFixed(1)} ${bend.y.toFixed(1)} ${end[0].toFixed(1)} ${end[1].toFixed(1)}`,
    sign: [near[0] + ny * 11 * side, near[1] - nx * 11 * side],
    late: stroke(-2.5) + stroke(2.5),
    reach: half,
  };
}

/* how much room the mark of a loop takes around its middle: half the name under it, and the name's height */
const MARK = { across: 84, up: 18, down: 36 } as const;

/* A causal loop diagram as it is laid out: everything where the document places it, inside the margin. What the
   document places left of or over where it starts moves the whole of it, so that nothing is cut off; nothing else
   does, so what is dragged away from an edge stays where it was let go. */
function laidOut(doc: DeepReadonly<CausalLoopDocument>) {
  const boxes = doc.variables.map(variable => {
    const width = widthOf(variable.name) + (variable.link ? 26 : 0);
    return {
      width,
      x: variable.x + width / 2,
      y: variable.y + BOX.height / 2,
      w: width / 2,
      h: BOX.height / 2,
    };
  });
  const arrows = doc.links.map(link =>
    boxes[link.from] && boxes[link.to]
      ? arrow(
          boxes[link.from],
          boxes[link.to],
          doc.loops,
          doc.links.some(other => other.from === link.to && other.to === link.from),
        )
      : null,
  );
  const reaches = arrows.flatMap(drawn => (drawn ? [drawn.reach] : []));
  const left = Math.min(
    ...boxes.map(box => box.x - box.w),
    ...doc.loops.map(loop => loop.x - MARK.across),
    ...reaches.map(reach => reach[0] - 16),
  );
  const top = Math.min(
    ...boxes.map(box => box.y - box.h),
    ...doc.loops.map(loop => loop.y - MARK.up),
    ...reaches.map(reach => reach[1] - 16),
  );
  const right = Math.max(
    ...boxes.map(box => box.x + box.w),
    ...doc.loops.map(loop => loop.x + MARK.across),
    ...reaches.map(reach => reach[0] + 16),
  );
  const bottom = Math.max(
    ...boxes.map(box => box.y + box.h),
    ...doc.loops.map(loop => loop.y + MARK.down),
    ...reaches.map(reach => reach[1] + 16),
  );
  return {
    boxes,
    arrows,
    moved: { x: BOX.margin - Math.min(0, left), y: BOX.margin - Math.min(0, top) },
    width: right - Math.min(0, left) + 2 * BOX.margin,
    height: bottom - Math.min(0, top) + 2 * BOX.margin,
  };
}
/* where the document places what is at a point of the diagram as it shows */
export const placeAt = (doc: DeepReadonly<CausalLoopDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: Math.round(at.y - moved.y) };
};

export const CausalLoops = ({
  item,
  doc,
  picked,
  pick,
  named,
  open,
  locked,
  change,
}: Shown<CausalLoopDocument>): VNode => {
  if (!doc || !(doc.variables.length + doc.loops.length))
    return <Nothing item={item} says="This causal loop diagram has no variables yet. The Toolbox adds one." />;
  const { boxes, arrows, moved, width, height } = laidOut(doc);
  /* a variable or the mark of a loop is dragged to another place */
  const moves =
    (list: 'variables' | 'loops', at: number, element: string) =>
    (event: PointerEvent): void => {
      if (locked) return;
      drag(event, (dx, dy) => {
        void change(doc => {
          doc[list][at].x += Math.round(dx);
          doc[list][at].y += Math.round(dy);
        }, element);
      });
    };
  const reinforcing = doc.loops.filter(loop => loop.type === 'R').length;
  const balancing = doc.loops.length - reinforcing;
  const loops = [reinforcing ? `${reinforcing} reinforcing` : '', balancing ? `${balancing} balancing` : '']
    .filter(Boolean)
    .join(' and ');
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${doc.variables.length} variables, ${doc.links.length} links${loops ? ` · ${loops} ${doc.loops.length === 1 ? 'loop' : 'loops'}` : ''}`}</span>
        <span class="hide-s">· Two strokes across an arrow mean the change comes late</span>
      </ToolBar>
      <div class="tbody">
        <div class="surf" style="display:flex">
          <div class="dg km-loops" style={`width:${width}px;height:${height}px;flex:none`}>
            <svg>
              <Arrow />
              <g transform={`translate(${moved.x.toFixed(1)} ${moved.y.toFixed(1)})`}>
                {doc.links.map((link, i) => {
                  const drawn = arrows[i];
                  if (!drawn) return '';
                  return (
                    <>
                      <path key={i} marker-end="url(#ar)" d={drawn.d} />
                      {link.delay ? <path class="late" d={drawn.late} /> : ''}
                      <text
                        class={link.sign === '+' ? 'plus' : 'minus'}
                        x={drawn.sign[0].toFixed(1)}
                        y={(drawn.sign[1] + 5).toFixed(1)}
                        text-anchor="middle"
                      >
                        {link.sign === '+' ? '+' : '−'}
                      </text>
                    </>
                  );
                })}
              </g>
            </svg>
            {doc.variables.map((variable, i) => (
              <div
                key={'v' + i}
                class="kx"
                style={`left:${(moved.x + boxes[i].x - boxes[i].w).toFixed(1)}px;top:${(moved.y + boxes[i].y - boxes[i].h).toFixed(1)}px;width:${boxes[i].width}px;height:${BOX.height}px`}
                onPointerDown={moves('variables', i, `v.${i}`)}
              >
                <button
                  class={'kn' + (picked === `v.${i}` ? ' on' : '')}
                  data-el={`v.${i}`}
                  onClick={() => pick(`v.${i}`)}
                >
                  <span>{variable.name}</span>
                </button>
                <Leads to={named(variable.link)} open={open} short />
              </div>
            ))}
            {doc.loops.map((loop, i) => (
              <button
                key={'o' + i}
                class={'km-loop ' + loop.type + (picked === `o.${i}` ? ' on' : '')}
                data-el={`o.${i}`}
                style={`left:${(moved.x + loop.x).toFixed(1)}px;top:${(moved.y + loop.y).toFixed(1)}px`}
                title={loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop'}
                onPointerDown={moves('loops', i, `o.${i}`)}
                onClick={() => pick(`o.${i}`)}
              >
                <b>{loop.type}</b>
                <span>{loop.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
