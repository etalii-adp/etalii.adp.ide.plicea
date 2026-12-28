/* An SVG file as its tool reads it: the elements of its XML, each with a key it is selected and named by (its id, or
   its place where it has none or shares it), what is drawn of it, the rules of its style sheets and its size. Every
   element keeps where it is written (library-xml), so that a change is a splice of the text it is about. */
import {
  attributeOf,
  elementsOf,
  readXml,
  textOf,
  type XmlElement,
  type XmlFault,
} from '../../../../libraries/library-xml/0.0.1/public';
import { classesOf, declarationsOf, lengthOf, ruledValue, rulesOf, withoutImportant, type Rule } from './style';
import { IDENTITY, inverse, moved, numbersOf, readTransform, times, type Box, type Matrix } from './matrix';
import { nonEmpty } from '../../../../../core/platform/present';

export const SVG = 'http://www.w3.org/2000/svg';

/** What stands before the name of an element or an attribute, with its colon; nothing where it has no prefix. */
export const prefixOf = (name: string): string => name.slice(0, name.lastIndexOf(':') + 1);

export interface SvgNode {
  readonly key: string;
  readonly element: XmlElement;
  readonly local: string;
  readonly id?: string;
  readonly parent?: SvgNode;
  readonly children: readonly SvgNode[];
  /* whether it is on the drawing itself, rather than in what is only used by it (defs, symbol, clipPath, metadata) */
  readonly drawn: boolean;
}
export interface SvgDocument {
  readonly text: string;
  readonly fault?: XmlFault;
  readonly root?: SvgNode;
  readonly byKey: ReadonlyMap<string, SvgNode>;
  /* the first element of each id */
  readonly byId: ReadonlyMap<string, SvgNode>;
  readonly rules: readonly Rule[];
}

/* the elements that draw a shape, those that hold others, and what is drawn from elsewhere */
export const SHAPES = ['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path'] as const;
export const GROUPS = ['g', 'a', 'switch', 'svg'] as const;
export const DRAWN: ReadonlySet<string> = new Set<string>([...SHAPES, ...GROUPS, 'text', 'image', 'use']);
export const isGroup = (node: SvgNode): boolean => (GROUPS as readonly string[]).includes(node.local);
export const isShape = (node: SvgNode): boolean => (SHAPES as readonly string[]).includes(node.local);

/* an id that can be a key: what is selected is kept as one text with spaces between */
const KEY = /^[^\s@][^\s]*$/;

/** The elements of an SVG file, from its text. */
export function readSvg(text: string): SvgDocument {
  const { root: xml, fault } = readXml(text);
  const byKey = new Map<string, SvgNode>();
  const byId = new Map<string, SvgNode>();
  const sheets: string[] = [];
  const times = new Map<string, number>();
  const count = (element: XmlElement): void => {
    const id = attributeOf(element, 'id');
    if (id) {
      times.set(id, (times.get(id) ?? 0) + 1);
    }
    elementsOf(element).forEach(count);
  };
  const read = (element: XmlElement, place: string, parent: SvgNode | undefined): SvgNode => {
    const id = attributeOf(element, 'id');
    const children: SvgNode[] = [];
    const isSvg = element.namespace === undefined || element.namespace === SVG;
    const node: SvgNode = {
      key: id && KEY.test(id) && times.get(id) === 1 ? id : `@${place}`,
      element,
      local: isSvg ? element.local : element.name,
      ...(id ? { id } : {}),
      ...(parent ? { parent } : {}),
      children,
      drawn: isSvg && DRAWN.has(element.local) && (!parent || (parent.drawn && isGroup(parent))),
    };
    byKey.set(node.key, node);
    if (id && !byId.has(id)) {
      byId.set(id, node);
    }
    if (node.local === 'style') {
      sheets.push(textOf(element));
    }
    elementsOf(element).forEach((child, at) => {
      children.push(read(child, place ? `${place}.${at}` : String(at), node));
    });
    return node;
  };
  if (!xml) {
    return { text, ...(fault ? { fault } : {}), byKey, byId, rules: [] };
  }
  count(xml);
  const root = read(xml, '', undefined);
  return { text, ...(fault ? { fault } : {}), root, byKey, byId, rules: sheets.flatMap(rulesOf) };
}

/** The value of an attribute of a node. */
export const attribute = (node: SvgNode, name: string): string | undefined => attributeOf(node.element, name);
/** What a node refers to: its href, or the older xlink:href. */
export const hrefOf = (node: SvgNode): string | undefined =>
  (attribute(node, 'href') ?? node.element.attributes.find(one => /^\w+:href$/.test(one.name))?.value)?.trim();

/** The nodes on the drawing under one, itself not included, from the back to the front. */
export function drawnIn(node: SvgNode): SvgNode[] {
  return node.children.filter(one => one.drawn).flatMap(one => [one, ...drawnIn(one)]);
}
/** Whether a node is another or within it. */
export function isWithin(node: SvgNode | undefined, other: SvgNode): boolean {
  for (let at = node; at; at = at.parent) {
    if (at === other) {
      return true;
    }
  }
  return false;
}

/* ---- what something looks like ------------------------------------------------------------------------------------ */

/* what a property is where nothing says it, and whether it is taken from what holds an element */
const DEFAULTS: Readonly<Record<string, string>> = {
  fill: 'black',
  stroke: 'none',
  'stroke-width': '1',
  'stroke-dasharray': 'none',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  opacity: '1',
  'font-size': '16',
  'font-family': '',
  'font-weight': 'normal',
  'font-style': 'normal',
  'text-anchor': 'start',
  display: 'inline',
  visibility: 'visible',
};
const OWN = new Set(['opacity', 'display', 'clip-path', 'mask', 'filter', 'transform']);

/** What a node itself says of a property: in its style, in a rule of a sheet, or as an attribute. */
export function saidOf(document: SvgDocument, node: SvgNode, property: string): string | undefined {
  const inline = declarationsOf(attribute(node, 'style') ?? '')
    .filter(one => one.name === property)
    .at(-1);
  return (
    (inline && withoutImportant(inline.value)) ??
    ruledValue(document.rules, property, node.local, node.id, classesOf(attribute(node, 'class'))) ??
    attribute(node, property)?.trim()
  );
}
/** What a property is for a node, taken from what holds it where it says nothing itself. */
export function valueOf(document: SvgDocument, node: SvgNode, property: string): string {
  for (let at: SvgNode | undefined = node; at; at = at.parent) {
    const said = saidOf(document, at, property);
    if (said !== undefined && said !== 'inherit') {
      return said;
    }
    if (OWN.has(property)) {
      break;
    }
  }
  return DEFAULTS[property] ?? '';
}

/* ---- where something is ------------------------------------------------------------------------------------------- */

/* what a file that says no size is as large as */
const DEFAULT_SIZE = { width: 300, height: 150 };

/** The part of the plane a drawing shows, in its own units: its viewBox, or its width and height. */
export function viewOf(node: SvgNode): Box {
  const box = numbersOf(attribute(node, 'viewBox') ?? '');
  const [x = 0, y = 0, w = 0, h = 0] = box ?? [];
  if (box?.length === 4 && w > 0 && h > 0) {
    return { x, y, width: w, height: h };
  }
  const width = lengthOf(attribute(node, 'width'));
  const height = lengthOf(attribute(node, 'height'));
  return {
    x: 0,
    y: 0,
    width: width && width > 0 ? width : DEFAULT_SIZE.width,
    height: height && height > 0 ? height : DEFAULT_SIZE.height,
  };
}

/* what a drawing within a drawing does to what it holds: it is moved to its place, and its viewBox made to fit */
function nestedMatrix(node: SvgNode): Matrix {
  const place = moved(lengthOf(attribute(node, 'x')) ?? 0, lengthOf(attribute(node, 'y')) ?? 0);
  const box = numbersOf(attribute(node, 'viewBox') ?? '');
  const width = lengthOf(attribute(node, 'width'));
  const height = lengthOf(attribute(node, 'height'));
  const [x = 0, y = 0, w = 0, h = 0] = box ?? [];
  if (!width || !height || !(w > 0) || !(h > 0)) {
    return place;
  }
  const k = Math.min(width / w, height / h);
  return times(place, {
    a: k,
    b: 0,
    c: 0,
    d: k,
    e: (width - k * w) / 2 - k * x,
    f: (height - k * h) / 2 - k * y,
  });
}

/** What a node's own transform does; none where it cannot be read or its style says one, which an editor cannot change. */
export function ownMatrix(document: SvgDocument, node: SvgNode): Matrix | undefined {
  const styled = declarationsOf(attribute(node, 'style') ?? '').some(one => one.name === 'transform');
  const ruled = ruledValue(document.rules, 'transform', node.local, node.id, classesOf(attribute(node, 'class')));
  return styled || ruled !== undefined ? undefined : readTransform(attribute(node, 'transform'));
}
/** What takes a place in what a node holds to its place on the drawing. */
export function matrixIn(document: SvgDocument, node: SvgNode | undefined): Matrix {
  if (!node?.parent) {
    return IDENTITY;
  }
  const own = ownMatrix(document, node) ?? IDENTITY;
  const inside = node.local === 'svg' ? times(own, nestedMatrix(node)) : own;
  return times(matrixIn(document, node.parent), inside);
}
/** What takes a place on the drawing to one in what holds a node; none where it is flattened. */
export const intoParent = (document: SvgDocument, node: SvgNode): Matrix | undefined =>
  inverse(matrixIn(document, node.parent));

/* ---- what something is called ------------------------------------------------------------------------------------- */

const KINDS: Readonly<Record<string, string>> = {
  svg: 'Drawing',
  g: 'Group',
  a: 'Link',
  switch: 'Choice',
  rect: 'Rectangle',
  circle: 'Circle',
  ellipse: 'Ellipse',
  line: 'Line',
  polyline: 'Line',
  polygon: 'Polygon',
  path: 'Path',
  text: 'Text',
  image: 'Picture',
  use: 'Copy',
};
export const kindOf = (node: SvgNode): string => KINDS[node.local] ?? node.local;
/** The title of a node: its title element, which a browser shows where the pointer rests. */
export function titleOf(node: SvgNode): string {
  const title = node.children.find(one => one.local === 'title');
  return title ? textOf(title.element).replace(/\s+/g, ' ').trim() : '';
}
/** What a node is called: its title, the label a drawing program gave it, its text, its id, else what it is. */
export function nameOf(node: SvgNode): string {
  const label = node.element.attributes.find(one => /^\w+:label$/.test(one.name))?.value.trim();
  const text = node.local === 'text' ? textOf(node.element).replace(/\s+/g, ' ').trim() : '';
  const short = text.length > 40 ? `${text.slice(0, 39)}…` : text;
  /* an id made by a program says nothing to a person */
  const id = node.id && !/^[a-z]?[0-9a-z]{25}$/.test(node.id) ? node.id : '';
  return (
    nonEmpty(titleOf(node)) ??
    nonEmpty(attribute(node, 'aria-label')?.trim()) ??
    nonEmpty(label) ??
    nonEmpty(short) ??
    nonEmpty(id) ??
    kindOf(node)
  );
}
