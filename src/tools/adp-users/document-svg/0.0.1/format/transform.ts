/* Moving, resizing, turning and flipping elements of an SVG. What only moves, and what is made larger or smaller
   upright, is written in the geometry of a shape itself (its x, its r, the d of a path) where that says the same, so
   that a file stays as a person would have written it; anything else is written in its transform. A shape painted with
   a gradient, a pattern or a clip that is placed on the drawing rather than on the shape has to keep both together, so
   it is always given a transform. */
import { applied, type Splice } from '../../../../libraries/library-xml/0.0.1/public';
import {
  boxOnto,
  IDENTITY,
  inverse,
  isIdentity,
  isMove,
  isUpright,
  moved,
  numbersOf,
  onto,
  said,
  times,
  writeTransform,
  type Matrix,
  type Point,
} from './matrix';
import {
  attribute,
  hrefOf,
  isWithin,
  matrixIn,
  nameOf,
  ownMatrix,
  readSvg,
  valueOf,
  viewOf,
  type SvgDocument,
  type SvgNode,
} from './read';
import { pointsIn } from './geometry';
import { movedPath, readPath, segmentsOf, transformedPath, writeSegments } from './path';
import { isPlain, lengthOf } from './style';
import { attributesSet, renamedTo, type Attributes } from './write';
import { present } from '../../../../../core/platform/present';

/** How many places a number in an element is written with: enough for a hundred-thousandth of the drawing. */
export function placesIn(document: SvgDocument, parent: SvgNode | undefined): number {
  const view = document.root ? viewOf(document.root) : { width: 300, height: 150 };
  const m = matrixIn(document, parent);
  const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
  return Math.min(8, Math.max(0, Math.ceil(4.7 - Math.log10(Math.max(view.width, view.height) / scale))));
}

/* what paints a shape is placed on the drawing, not on the shape: then the shape cannot move without it */
function isTied(document: SvgDocument, node: SvgNode): boolean {
  const units: Readonly<Record<string, readonly [name: string, tied: (value: string | undefined) => boolean]>> = {
    linearGradient: ['gradientUnits', value => value === 'userSpaceOnUse'],
    radialGradient: ['gradientUnits', value => value === 'userSpaceOnUse'],
    pattern: ['patternUnits', () => true],
    filter: ['filterUnits', value => value === 'userSpaceOnUse'],
    mask: ['maskContentUnits', value => value !== 'objectBoundingBox'],
    clipPath: ['clipPathUnits', value => value !== 'objectBoundingBox'],
  };
  for (const property of ['fill', 'stroke', 'clip-path', 'mask', 'filter']) {
    const id = /url\(\s*["']?#([^)"']+)/.exec(valueOf(document, node, property))?.[1];
    let paint = id === undefined ? undefined : document.byId.get(id);
    for (let deep = 0; paint && deep < 8; deep++) {
      const [name, tied] = units[paint.local] ?? ['', () => true];
      const said = attribute(paint, name);
      const next = said === undefined ? document.byId.get((hrefOf(paint) ?? '').replace(/^#/, '')) : undefined;
      if (!next && tied(said)) {
        return true;
      }
      paint = next;
    }
  }
  return false;
}

/* how the attributes of an element's geometry are transformed; none where they cannot say it */
function geometryBy(node: SvgNode, m: Matrix, places: number): Attributes | undefined {
  const n = (value: number): string => said(value, places);
  const has = (...names: readonly string[]): boolean => names.every(name => isPlain(attribute(node, name)));
  const number = (name: string): number => lengthOf(attribute(node, name)) ?? 0;
  const at = (x: string, y: string): Point => onto(m, { x: number(x), y: number(y) });
  /* an attribute that is not written and stays 0 is not written */
  const set = (values: Readonly<Record<string, number>>): Attributes =>
    Object.fromEntries(
      Object.entries(values).flatMap(([name, value]) =>
        attribute(node, name) === undefined && n(value) === '0' ? [] : [[name, n(value)]],
      ),
    );
  switch (node.local) {
    case 'rect':
    case 'image': {
      if (!has('x', 'y', 'width', 'height', 'rx', 'ry') || (node.local === 'image' && (m.a < 0 || m.d < 0))) {
        return undefined;
      }
      if (isMove(m)) {
        return set({ ...at('x', 'y') });
      }
      const box = boxOnto(m, { x: number('x'), y: number('y'), width: number('width'), height: number('height') });
      const [kx, ky] = [Math.abs(m.a), Math.abs(m.d)];
      const even = Math.abs(kx - ky) < 1e-6 * kx;
      if (node.local === 'image') {
        return { ...set({ ...box }), ...(even ? {} : { preserveAspectRatio: 'none' }) };
      }
      const [rx, ry] = [attribute(node, 'rx'), attribute(node, 'ry')];
      const round = rx !== undefined || ry !== undefined;
      const across = (lengthOf(rx ?? ry) ?? 0) * kx;
      const down = (lengthOf(ry ?? rx) ?? 0) * ky;
      return {
        ...set({ ...box }),
        ...(round ? { rx: n(across), ...(even && ry === undefined ? {} : { ry: n(down) }) } : {}),
      };
    }
    case 'circle':
      return has('cx', 'cy', 'r')
        ? {
            ...set({ cx: at('cx', 'cy').x, cy: at('cx', 'cy').y }),
            ...(isMove(m)
              ? {}
              : Math.abs(Math.abs(m.a) - Math.abs(m.d)) < 1e-6 * Math.abs(m.a)
                ? { r: n(number('r') * Math.abs(m.a)) }
                : { r: null, rx: n(number('r') * Math.abs(m.a)), ry: n(number('r') * Math.abs(m.d)) }),
          }
        : undefined;
    case 'ellipse':
      return has('cx', 'cy', 'rx', 'ry')
        ? {
            ...set({ cx: at('cx', 'cy').x, cy: at('cx', 'cy').y }),
            ...(isMove(m) ? {} : { rx: n(number('rx') * Math.abs(m.a)), ry: n(number('ry') * Math.abs(m.d)) }),
          }
        : undefined;
    case 'line': {
      const [from, to] = [at('x1', 'y1'), at('x2', 'y2')];
      return has('x1', 'y1', 'x2', 'y2') ? set({ x1: from.x, y1: from.y, x2: to.x, y2: to.y }) : undefined;
    }
    case 'polyline':
    case 'polygon':
      return numbersOf(attribute(node, 'points') ?? '')
        ? {
            points: writePoints(
              pointsIn(attribute(node, 'points')).map(point => onto(m, point)),
              places,
            ),
          }
        : undefined;
    case 'path': {
      const { commands, at: fault } = readPath(attribute(node, 'd') ?? '');
      if (fault !== undefined || !commands.length) {
        return undefined;
      }
      return {
        d: isMove(m)
          ? movedPath(commands, m.e, m.f, places)
          : writeSegments(transformedPath(segmentsOf(commands), m), places),
      };
    }
    case 'use':
    case 'svg':
      return isMove(m) && has('x', 'y') ? set({ ...at('x', 'y') }) : undefined;
    default:
      return undefined;
  }
}
/** The points of a polygon as they are written. */
export const writePoints = (points: readonly Point[], places: number): string =>
  points.map(({ x, y }) => `${said(x, places)},${said(y, places)}`).join(' ');

/* a text is moved with every part of it that has a place of its own; none where one is placed by a unit of its size */
function movedText(text: string, node: SvgNode, m: Matrix, places: number): Splice[] | undefined {
  const splices: Splice[] = [];
  const shift = (one: SvgNode, isTop: boolean): boolean => {
    const set: Record<string, string> = {};
    for (const [name, by] of [
      ['x', m.e],
      ['y', m.f],
    ] as const) {
      const was = attribute(one, name);
      const numbers = was === undefined ? (isTop ? [0] : []) : numbersOf(was);
      if (!numbers) {
        return false;
      }
      if (numbers.length && !(was === undefined && said(by, places) === '0')) {
        set[name] = numbers.map(number => said(number + by, places)).join(' ');
      }
    }
    splices.push(...attributesSet(text, one, set));
    return one.children.every(child => (child.local === 'tspan' ? shift(child, false) : true));
  };
  return shift(node, true) ? splices : undefined;
}

/* the splices that transform one node by a matrix in what holds it, or, where within, in the node's own units */
function transformedNode(document: SvgDocument, node: SvgNode, m: Matrix, within: boolean): Splice[] {
  const { text } = document;
  const own = ownMatrix(document, node);
  if (!own) {
    throw new Error(`${nameOf(node)} is placed by its style, which only the text of the file can change.`);
  }
  const places = placesIn(document, node.parent);
  const turnedOnly = !isIdentity(own) && writeTransform(own, 8).startsWith('rotate');
  const free = !isTied(document, node);
  const written = (to: Matrix): Attributes => ({ transform: writeTransform(to, places) || null });
  /* what stands turned about a point moves with that point */
  if (!within && isMove(m) && free && (isIdentity(own) || turnedOnly)) {
    const turn = turnedOnly ? written(times(times(m, own), moved(-m.e, -m.f))) : {};
    if (node.local === 'text') {
      const splices = movedText(text, node, m, places);
      if (splices) {
        return [...splices, ...attributesSet(text, node, turn)];
      }
    }
    const geometry = geometryBy(node, m, places);
    if (geometry) {
      return attributesSet(text, node, { ...geometry, ...turn });
    }
  }
  const inOwn = within || isIdentity(own);
  if (inOwn && free && (isUpright(m) || node.local === 'line') && Math.abs(m.a * m.d) > 1e-12) {
    const geometry = geometryBy(node, m, places);
    if (geometry) {
      const round = node.local === 'circle' && 'rx' in geometry;
      return [...attributesSet(text, node, geometry), ...(round ? renamedTo(node, 'ellipse') : [])];
    }
  }
  return attributesSet(text, node, written(within ? times(own, m) : times(m, own)));
}

/** The nodes of some keys that no other of them holds, in the order they are drawn. */
export function topmost(document: SvgDocument, keys: readonly string[]): SvgNode[] {
  const named = new Set(keys.flatMap(key => document.byKey.get(key) ?? []));
  return [...document.byKey.values()].filter(
    node =>
      named.has(node) &&
      node.drawn &&
      node.parent &&
      ![...named].some(other => other !== node && isWithin(node.parent, other)),
  );
}

/** The text with elements moved, resized, turned or flipped, each by a matrix on the drawing. A single element that is
    resized as it stands turned is given a matrix in its own units (within). */
export function transformed(
  text: string,
  by: ReadonlyMap<string, Matrix>,
  options: { readonly within?: boolean } = {},
): string {
  const document = readSvg(text);
  const splices: Splice[] = [];
  for (const node of topmost(document, [...by.keys()])) {
    const m = present(by.get(node.key), 'by.get(node.key)');
    if (isIdentity(m)) {
      continue;
    }
    if (options.within) {
      splices.push(...transformedNode(document, node, m, true));
      continue;
    }
    const outside = matrixIn(document, node.parent);
    const back = inverse(outside);
    if (!back) {
      throw new Error(`${nameOf(node)} is in a group that is flattened to nothing.`);
    }
    splices.push(...transformedNode(document, node, times(times(back, m), outside), false));
  }
  return applied(text, splices);
}
/** The same matrix for each of some elements. */
export const each = (keys: readonly string[], m: Matrix): Map<string, Matrix> => new Map(keys.map(key => [key, m]));

/** What takes a place in an element itself, after its own transform, to its place on the drawing. */
export const matrixOf = (document: SvgDocument, node: SvgNode): Matrix =>
  times(matrixIn(document, node.parent), ownMatrix(document, node) ?? IDENTITY);
