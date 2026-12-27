/* Where the elements of an SVG are, worked out from its text alone, for whoever has no page to measure them on: the
   agent, the items and the size of a drawing. A text is as wide as its letters usually are; everything else is exact.
   The page measures what it drew itself (client/paper.ts). */
import { textOf } from '../../../../libraries/library-xml/0.0.1/public';
import { boxAround, boxOf, boxOnto, IDENTITY, numbersOf, times, type Box } from './matrix';
import {
  attribute,
  hrefOf,
  isGroup,
  matrixIn,
  ownMatrix,
  valueOf,
  viewOf,
  type SvgDocument,
  type SvgNode,
} from './read';
import { boxOfPath } from './path-points';
import { readPath, segmentsOf } from './path';
import { lengthOf } from './style';

const number = (node: SvgNode, name: string): number => lengthOf(attribute(node, name)) ?? 0;

/* the box of what a node draws itself, in its own units, before its transform; none where it draws nothing */
export function ownBox(document: SvgDocument, node: SvgNode, deep = 0): Box | undefined {
  switch (node.local) {
    case 'rect':
    case 'image': {
      const [width, height] = [number(node, 'width'), number(node, 'height')];
      return width > 0 && height > 0 ? { x: number(node, 'x'), y: number(node, 'y'), width, height } : undefined;
    }
    case 'circle':
    case 'ellipse': {
      const rx = number(node, node.local === 'circle' ? 'r' : 'rx');
      const ry = node.local === 'circle' ? rx : number(node, 'ry');
      return rx > 0 && ry > 0
        ? { x: number(node, 'cx') - rx, y: number(node, 'cy') - ry, width: 2 * rx, height: 2 * ry }
        : undefined;
    }
    case 'line':
      return boxAround([
        { x: number(node, 'x1'), y: number(node, 'y1') },
        { x: number(node, 'x2'), y: number(node, 'y2') },
      ]);
    case 'polyline':
    case 'polygon':
      return boxAround(pointsIn(attribute(node, 'points')));
    case 'path':
      return boxOfPath(segmentsOf(readPath(attribute(node, 'd') ?? '').commands));
    case 'text':
      return boxOfText(document, node);
    case 'use': {
      const used = document.byId.get((hrefOf(node) ?? '').replace(/^#/, ''));
      const box = used && deep < 8 ? boxIn(document, used, deep + 1) : undefined;
      return box && { ...box, x: box.x + number(node, 'x'), y: box.y + number(node, 'y') };
    }
    default:
      return holdsBox(document, node, deep);
  }
}
/* the box around what a group holds, in its units */
function holdsBox(document: SvgDocument, node: SvgNode, deep: number): Box | undefined {
  if (!isGroup(node) && node.local !== 'symbol') {
    return undefined;
  }
  if (node.local === 'svg' && node.parent && attribute(node, 'width') && attribute(node, 'height')) {
    const [width, height] = [number(node, 'width'), number(node, 'height')];
    return { x: number(node, 'x'), y: number(node, 'y'), width, height };
  }
  return boxOf(node.children.flatMap(one => boxIn(document, one, deep) ?? []));
}
/* the box of a node in the units of what holds it */
function boxIn(document: SvgDocument, node: SvgNode, deep = 0): Box | undefined {
  const box = ownBox(document, node, deep);
  return box && boxOnto(ownMatrix(document, node) ?? IDENTITY, box);
}
/** The box of a node on the drawing. */
export function boxOfNode(document: SvgDocument, node: SvgNode): Box | undefined {
  const box = ownBox(document, node);
  const whole = times(matrixIn(document, node.parent), ownMatrix(document, node) ?? IDENTITY);
  return box && boxOnto(whole, box);
}
/** The box around everything a drawing draws. */
export const boxOfDrawing = (document: SvgDocument): Box | undefined =>
  document.root && boxOf(document.root.children.flatMap(one => (one.drawn ? (boxOfNode(document, one) ?? []) : [])));

/** The points of a polygon or a line of several pieces. */
export function pointsIn(points: string | undefined): Array<{ x: number; y: number }> {
  const numbers = numbersOf(points ?? '') ?? [];
  return Array.from({ length: Math.floor(numbers.length / 2) }, (_, i) => ({
    x: numbers[2 * i] ?? 0,
    y: numbers[2 * i + 1] ?? 0,
  }));
}

/* how wide a letter is against its size, as most typefaces have it */
const WIDE = 0.55;
function boxOfText(document: SvgDocument, node: SvgNode): Box | undefined {
  const lines = linesOf(node);
  const size = lengthOf(valueOf(document, node, 'font-size')) ?? 16;
  const width = Math.max(...lines.map(line => line.length)) * size * WIDE;
  if (!width) {
    return undefined;
  }
  const anchor = valueOf(document, node, 'text-anchor');
  const x = numbersOf(attribute(node, 'x') ?? '')?.[0] ?? 0;
  const y = numbersOf(attribute(node, 'y') ?? '')?.[0] ?? 0;
  return {
    x: x - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0),
    y: y - size * 0.9,
    width,
    height: size * 1.2 * lines.length,
  };
}
/** The lines of a text: one for each of its parts that starts at a place of its own, else the whole as one. */
export function linesOf(node: SvgNode): string[] {
  const parts = node.children.filter(one => one.local === 'tspan');
  const said = (text: string): string => text.replace(/\s+/g, ' ').trim();
  return parts.length > 1 && parts.every(one => attribute(one, 'x') !== undefined)
    ? parts.map(one => said(textOf(one.element)))
    : [
        said(
          node.element.children
            .filter(one => one.kind === 'text' || one.local === 'tspan')
            .map(textOf)
            .join(''),
        ),
      ];
}
/** The size of a drawing as it is shown elsewhere, in pixels: its width and height, else the size of its view. */
export function sizeOf(root: SvgNode): { width: number; height: number } {
  const view = viewOf(root);
  return {
    width: lengthOf(attribute(root, 'width')) ?? view.width,
    height: lengthOf(attribute(root, 'height')) ?? view.height,
  };
}
