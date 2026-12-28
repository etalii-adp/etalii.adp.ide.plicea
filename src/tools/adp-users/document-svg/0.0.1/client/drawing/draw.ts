/* What is being drawn on an SVG drawing before it is in the file: a shape dragged from one corner to the other, a path
   put down place by place with the curves dragged from them, and a freehand line. Each is the segments of a path, so
   it is shown one way (opened.tsx), and becomes a shape of the file when it ends. */
import type { NewShape } from '../../format/edit';
import type { Point } from '../../format/matrix';
import { smoothed } from '../../format/path-points';
import { writeSegments, type Segment } from '../../format/path';
import { boxTo } from '../operations';
import { boxedShape, cornersLook, isBoxed, straightened } from './primitives';

/* a place of a path that is drawn: where it is, and how far the pointer was dragged from it, which curves the path */
export interface Anchor {
  readonly at: Point;
  readonly pull?: Point;
}
const mirrored = ({ at, pull }: Anchor): Point => (pull ? { x: 2 * at.x - pull.x, y: 2 * at.y - pull.y } : at);
/** The path through some anchors, closed where that is asked. */
export function pathThrough(anchors: readonly Anchor[], closes: boolean): Segment[] {
  const [first] = anchors;
  if (!first) {
    return [];
  }
  const to = (from: Anchor, next: Anchor): Segment =>
    from.pull || next.pull
      ? { type: 'C', c1: from.pull ?? from.at, c2: mirrored(next), to: next.at }
      : { type: 'L', to: next.at };
  const found: Segment[] = [{ type: 'M', to: first.at }];
  anchors.slice(1).forEach((anchor, i) => {
    found.push(to(anchors[i] ?? first, anchor));
  });
  if (closes) {
    const last = anchors.at(-1) ?? first;
    if (last.pull || first.pull) {
      found.push(to(last, first));
    }
    found.push({ type: 'Z', to: first.at });
  }
  return found;
}

/** What a drag with a way of the Toolbox draws, with what it adds to its look; none for a way that is not dragged. */
export function dragged(
  way: string,
  places: readonly Point[],
  even: boolean,
  slack: number,
): { shape: NewShape; look: Record<string, string> } | undefined {
  const [from, to] = [places[0], places.at(-1)];
  if (!from || !to) {
    return undefined;
  }
  if (way === 'freehand') {
    return { shape: { what: 'path', segments: smoothed(places, slack) }, look: {} };
  }
  if (way === 'line') {
    return { shape: { what: 'line', from, to: even ? straightened(from, to) : to }, look: {} };
  }
  if (!isBoxed(way)) {
    return undefined;
  }
  const box = boxTo(from, to, even);
  return box.width > 0 && box.height > 0 ? { shape: boxedShape(way, box), look: cornersLook(way, box) } : undefined;
}
/** The outline of a new shape as the data of a path, for the line that shows it while it is drawn. */
export function outline(shape: NewShape): string {
  switch (shape.what) {
    case 'rect':
      return `M${shape.x} ${shape.y}h${shape.width}v${shape.height}h${-shape.width}Z`;
    case 'ellipse': {
      const [rx, ry] = [shape.width / 2, shape.height / 2];
      return `M${shape.x} ${shape.y + ry}a${rx} ${ry} 0 0 1 ${shape.width} 0a${rx} ${ry} 0 0 1 ${-shape.width} 0Z`;
    }
    case 'line':
      return `M${shape.from.x} ${shape.from.y}L${shape.to.x} ${shape.to.y}`;
    case 'path':
      return writeSegments(shape.segments, 6);
    default:
      return '';
  }
}
