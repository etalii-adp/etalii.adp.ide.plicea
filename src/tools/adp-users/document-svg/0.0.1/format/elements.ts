/* Edits of the elements of an SVG drawing: their style, their text, their title, and adding or copying one. */
import {
  type SvgDocument,
  type SvgNode,
  attribute,
  isGroup,
  isWithin,
  matrixIn,
  nameOf,
  prefixOf,
  readSvg,
  saidOf,
} from './read';
import { each, topmost, transformed } from './transform';
import { present } from '../../../../../core/platform/present';
import { type Attributes, attributesSet, inserted, markupOf, referredIn, referring, removed, styleSet } from './write';
import { type Splice, applied, escaped } from '../../../../libraries/library-xml/0.0.1/public';
import { linesOf } from './geometry';
import { type Matrix, inverse, isIdentity } from './matrix';

/* a text after a change, and what is selected then */
export interface Edited {
  readonly text: string;
  readonly keys: readonly string[];
}

/** The document of a text that can be changed: one whose XML is well-formed and whose root is an svg. */
export function changeable(text: string): SvgDocument & { readonly root: SvgNode } {
  const document = readSvg(text);
  if (document.fault || document.root?.local !== 'svg') {
    throw new Error('The file is no well-formed SVG. Correct its text first; the Problems say where it is wrong.');
  }
  return { ...document, root: document.root };
}
/* The element with an id. */
export function nodeOf(document: SvgDocument, key: string): SvgNode {
  const node = document.byKey.get(key);
  if (!node) {
    throw new Error('The element is no longer in the drawing.');
  }
  return node;
}
/* The elements that are chosen, or why there are none. */
export function chosen(document: SvgDocument, keys: readonly string[]): SvgNode[] {
  const nodes = topmost(document, keys);
  if (!nodes.length) {
    throw new Error('Nothing of the drawing is selected.');
  }
  return nodes;
}
/* the place of a node: among all that what holds it holds */
export const placeIn = (node: SvgNode): number => present(node.parent, 'node.parent').children.indexOf(node);
/* the keys, in a text after a change, of the children of an element at some places; the element is found by its way
   from the root, as its key may have changed with its ids */
export function keysAt(text: string, parent: SvgNode, places: readonly number[]): string[] {
  const way: number[] = [];
  for (let at = parent; at.parent; at = at.parent) {
    way.unshift(placeIn(at));
  }
  let into = readSvg(text).root;
  for (const place of way) {
    into = into?.children[place];
  }
  return places.flatMap(place => into?.children[place]?.key ?? []);
}

/* ---- what something looks like and says ---------------------------------------------------------------------------- */

/** Sets properties of what elements look like (fill, stroke, opacity, a font). A group passes them on to what it holds,
    so what in it says a property itself is set too, but for what is said to have no fill or no stroke. */
export function setStyle(text: string, keys: readonly string[], set: Attributes): string {
  const document = changeable(text);
  const splices: Splice[] = [];
  const own = Object.fromEntries(Object.entries(set).filter(([name]) => name === 'opacity'));
  const passed = Object.entries(set).filter(([name]) => name !== 'opacity');
  const below = (node: SvgNode): void => {
    for (const child of node.children.filter(one => one.drawn)) {
      const says = passed.filter(([name]) => {
        const said = saidOf(document, child, name);
        return said !== undefined && said !== 'none';
      });
      splices.push(...styleSet(document, child, Object.fromEntries(says)));
      below(child);
    }
  };
  for (const node of chosen(document, keys)) {
    splices.push(...styleSet(document, node, { ...own, ...Object.fromEntries(passed) }));
    if (isGroup(node) && passed.length) {
      below(node);
    }
  }
  return applied(text, splices);
}
/** Sets attributes of one element as they are written. */
export function setAttributes(text: string, key: string, set: Attributes): string {
  const document = changeable(text);
  return applied(text, attributesSet(text, nodeOf(document, key), set));
}
/** Gives an element a title, which is its name here and what a browser shows where the pointer rests; empty takes it
    away. */
export function setTitle(text: string, key: string, title: string): string {
  const document = changeable(text);
  const node = nodeOf(document, key);
  const name = title.replace(/\s+/g, ' ').trim();
  const was = node.children.find(one => one.local === 'title');
  if (was) {
    const { tag, close, span } = was.element;
    if (!name) {
      return applied(text, [removed(text, was)]);
    }
    return applied(text, [
      close
        ? { start: tag.end, end: close.start, text: escaped(name) }
        : { ...span, text: `<${was.element.name}>${escaped(name)}</${was.element.name}>` },
    ]);
  }
  if (!name) {
    return text;
  }
  const prefix = prefixOf(node.element.name);
  const { tag, close } = node.element;
  const markup = `<${prefix}title>${escaped(name)}</${prefix}title>`;
  /* a title is the first thing an element holds; within a text it would be a part of its lines, so no white space */
  if (close) {
    const space = node.local === 'text' ? '' : present(/^\s*/.exec(text.slice(tag.end, close.start)), 'white space')[0];
    return applied(text, [
      { start: tag.end, end: tag.end, text: (space.includes('\n') && node.children.length ? space : '') + markup },
    ]);
  }
  const slash = text.lastIndexOf('/', tag.end);
  const before = /\s$/.test(text.slice(0, slash)) ? slash - 1 : slash;
  return applied(text, [{ start: before, end: tag.end, text: `>${markup}</${node.element.name}>` }]);
}
/** Gives an element another id, with everything that refers to it by the old one. */
export function setId(text: string, key: string, id: string): string {
  const document = changeable(text);
  const node = nodeOf(document, key);
  if (!/^[A-Za-z_][\w.-]*$/.test(id)) {
    throw new Error('An id starts with a letter and holds letters, digits, dots, hyphens and underscores.');
  }
  const other = document.byId.get(id);
  if (other && other !== node) {
    throw new Error(`Another element has the id ${id}.`);
  }
  const ids = new Map(node.id && document.byId.get(node.id) === node ? [[node.id, id]] : []);
  return applied(text, [...attributesSet(text, node, { id }), ...renamedIds(document, ids)]);
}
/* the splices that make everything of a document that refers to ids refer to them by other names */
function renamedIds(document: SvgDocument, ids: ReadonlyMap<string, string>): Splice[] {
  if (!ids.size) {
    return [];
  }
  return [...document.byKey.values()].flatMap(node =>
    node.element.attributes.flatMap(({ name, value, valueSpan }) => {
      const now = referring(name, value, ids);
      return now === value ? [] : [{ ...valueSpan, text: escaped(now) }];
    }),
  );
}
/** Sets what a text says, line by line. Lines that stay in their number keep what they look like. */
export function setText(text: string, key: string, said: string): string {
  const document = changeable(text);
  const node = nodeOf(document, key);
  if (node.local !== 'text') {
    throw new Error(`${nameOf(node)} is no text.`);
  }
  const lines = said
    .replace(/\r\n/g, '\n')
    .replace(/(?<!\n)\n+$/, '')
    .split('\n');
  const parts = node.children.filter(one => one.local === 'tspan');
  const was = linesOf(node);
  const { tag, close, name } = node.element;
  const isPlainPart = (part: SvgNode): boolean => !part.children.length && !!part.element.close;
  if (was.length === lines.length && was.length > 1 && parts.every(isPlainPart)) {
    return applied(
      text,
      parts.flatMap((part, i) =>
        lines[i] === was[i]
          ? []
          : [
              {
                start: part.element.tag.end,
                end: present(part.element.close, 'part.element.close').start,
                text: escaped(lines[i] ?? ''),
              },
            ],
      ),
    );
  }
  const only = parts[0];
  if (lines.length === 1 && was.length === 1 && parts.length === 1 && only && isPlainPart(only)) {
    const around = node.element.children.filter(one => one.kind === 'text' && one.text.trim());
    if (!around.length) {
      return applied(text, [
        {
          start: only.element.tag.end,
          end: present(only.element.close, 'only.element.close').start,
          text: escaped(lines[0] ?? ''),
        },
      ]);
    }
  }
  const prefix = prefixOf(name);
  const x = attribute(node, 'x') ?? attribute(parts[0] ?? node, 'x') ?? '0';
  const title = node.children.filter(one => one.local === 'title').map(one => markupOf(text, one));
  const content =
    title.join('') +
    (lines.length === 1
      ? escaped(lines[0] ?? '')
      : lines
          .map(
            (line, i) =>
              `<${prefix}tspan x="${escaped(x)}" dy="${i ? '1.2em' : '0'}">${escaped(line) || ' '}</${prefix}tspan>`,
          )
          .join(''));
  if (!close) {
    const slash = text.lastIndexOf('/', tag.end);
    return applied(text, [{ start: slash, end: tag.end, text: `>${content}</${name}>` }]);
  }
  return applied(text, [{ start: tag.end, end: close.start, text: content }]);
}

/* ---- adding, taking away and copying --------------------------------------------------------------------------------- */

/** Puts new elements in a drawing, in front of what a group holds (the drawing itself where none is named). The markup is
    in the units of the drawing: in a group that is moved or scaled, it is placed where it was meant. */
export function added(text: string, markups: readonly string[], into?: string): Edited {
  const document = changeable(text);
  const named = into === undefined ? undefined : document.byKey.get(into);
  const parent = named && isGroup(named) ? named : document.root;
  const prefixed = document.root.element.name.includes(':');
  const all = prefixed
    ? markups.map(one => one.replace(/^<([\w-]+)/, '<$1 xmlns="http://www.w3.org/2000/svg"'))
    : markups;
  const now = applied(text, [inserted(text, parent, all)]);
  const from = parent.children.length;
  const keys = keysAt(
    now,
    parent,
    all.map((_, i) => from + i),
  );
  const m = matrixIn(document, parent);
  const back = isIdentity(m) ? undefined : inverse(m);
  return back ? { text: transformed(now, each(keys, back)), keys } : { text: now, keys };
}
/** Takes elements away. */
export function without(text: string, keys: readonly string[]): string {
  const document = changeable(text);
  return applied(
    text,
    chosen(document, keys).map(node => removed(text, node)),
  );
}

/* what was copied: each element's markup with where it stood, and what it refers to elsewhere in its file */
export interface CopiedSvg {
  readonly elements: ReadonlyArray<{ readonly markup: string; readonly matrix: Matrix }>;
  readonly used: ReadonlyArray<{ readonly id: string; readonly markup: string }>;
}
/** What is copied of a drawing, as it can be put into another. */
export function copied(text: string, keys: readonly string[]): CopiedSvg {
  const document = changeable(text);
  const nodes = chosen(document, keys);
  const used = new Map<string, SvgNode>();
  const look = (node: SvgNode): void => {
    for (const { name, value } of node.element.attributes) {
      for (const id of referredIn(name, value)) {
        const found = document.byId.get(id);
        if (found && !used.has(id) && !nodes.some(one => isWithin(found, one))) {
          used.set(id, found);
          look(found);
        }
      }
    }
    node.children.forEach(look);
  };
  nodes.forEach(look);
  return {
    elements: nodes.map(node => ({ markup: markupOf(text, node), matrix: matrixIn(document, node.parent) })),
    used: [...used].map(([id, node]) => ({ id, markup: markupOf(text, node) })),
  };
}
