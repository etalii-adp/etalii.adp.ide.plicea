/* What a person or the agent does to an SVG, each from the text of the file to its text after it, with the keys of what
   is selected then. Everything is written by splices (write.ts, transform.ts), so what a change is not about stays byte
   for byte as it was: the ids, groups, definitions, styles, comments and white space of the file. What cannot be done is
   thrown as an Error that says why. */
import { applied, escaped, placeOf, type Splice } from '../../../../libraries/library-xml/0.0.1/public';
import { present } from '../../../../../core/platform/present';
import {
  boxOf,
  IDENTITY,
  inverse,
  isIdentity,
  middleOf,
  moved,
  said,
  times,
  type Box,
  type Matrix,
  type Point,
} from './matrix';
import {
  attribute,
  isGroup,
  isShape,
  isWithin,
  kindOf,
  matrixIn,
  nameOf,
  ownMatrix,
  prefixOf,
  readSvg,
  saidOf,
  viewOf,
  type SvgDocument,
  type SvgNode,
} from './read';
import { boxOfDrawing, linesOf, pointsIn } from './geometry';
import { readPath, segmentsOf, writeSegments, type Segment } from './path';
import { classesOf, declarationsOf, isPlain, lengthOf, ruledValue } from './style';
import { each, placesIn, topmost, transformed, writePoints } from './transform';
import {
  attributesSet,
  fragmentOf,
  inserted,
  markupOf,
  newSvgId,
  referredIn,
  referring,
  removed,
  renamedTo,
  styleSet,
  type Attributes,
} from './write';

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
function nodeOf(document: SvgDocument, key: string): SvgNode {
  const node = document.byKey.get(key);
  if (!node) {
    throw new Error('The element is no longer in the drawing.');
  }
  return node;
}
function chosen(document: SvgDocument, keys: readonly string[]): SvgNode[] {
  const nodes = topmost(document, keys);
  if (!nodes.length) {
    throw new Error('Nothing of the drawing is selected.');
  }
  return nodes;
}
/* the place of a node: among all that what holds it holds */
const placeIn = (node: SvgNode): number => present(node.parent, 'node.parent').children.indexOf(node);
/* the keys, in a text after a change, of the children of an element at some places; the element is found by its way
   from the root, as its key may have changed with its ids */
function keysAt(text: string, parent: SvgNode, places: readonly number[]): string[] {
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
/** Markup with new ids for what it holds, and what it refers to by the names given. Attributes of a program the file it
    goes into says nothing of are left out. */
function renewed(markup: string, known: ReadonlySet<string>, others: ReadonlyMap<string, string>): string {
  const fragment = fragmentOf(markup);
  if (fragment.fault || !fragment.root) {
    throw new Error(`The markup is no well-formed XML: ${fragment.fault?.message ?? 'it holds no element'}`);
  }
  const ids = new Map(others);
  for (const id of fragment.byId.keys()) {
    ids.set(id, newSvgId());
  }
  const splices: Splice[] = [];
  const within = (node: SvgNode): void => {
    for (const { name, value, valueSpan, span } of node.element.attributes) {
      const prefix = /^([\w-]+):/.exec(name)?.[1];
      if (name === 'id') {
        splices.push({ ...valueSpan, text: ids.get(value) ?? newSvgId() });
      } else if (prefix === 'xlink' && !known.has('xlink') && name === 'xlink:href') {
        splices.push({ ...span, text: `href="${escaped(referring(name, value, ids))}"` });
      } else if (prefix && prefix !== 'xml' && prefix !== 'xmlns' && !known.has(prefix)) {
        const before = /\s$/.test(fragment.text.slice(0, span.start)) ? 1 : 0;
        splices.push({ start: span.start - before, end: span.end, text: '' });
      } else {
        const now = referring(name, value, ids);
        if (now !== value) {
          splices.push({ ...valueSpan, text: escaped(now) });
        }
      }
    }
    for (const child of node.children) {
      const prefix = /^([\w-]+):/.exec(child.element.name)?.[1];
      if (prefix && !known.has(prefix)) {
        splices.push(removed(fragment.text, child));
      } else {
        within(child);
      }
    }
  };
  fragment.root.children.forEach(within);
  return applied(fragment.text, splices).slice(fragment.before, -'</svg>'.length);
}
const prefixesOf = (document: SvgDocument): Set<string> =>
  new Set((document.root?.element.attributes ?? []).flatMap(one => /^xmlns:(.+)$/.exec(one.name)?.[1] ?? []));

/** Puts what was copied in a drawing, moved by so far, with what it refers to where the drawing does not have it. */
export function pasted(text: string, copy: CopiedSvg, by: Point, into?: string): Edited {
  const document = changeable(text);
  const known = prefixesOf(document);
  const others = new Map<string, string>();
  const missing = copy.used.filter(({ id, markup }) => {
    const there = document.byId.get(id);
    if (there && markupOf(text, there) === markup) {
      return false;
    }
    if (there) {
      others.set(id, newSvgId());
    }
    return true;
  });
  let now = text;
  if (missing.length) {
    const kept = missing.map(({ id, markup }) => {
      const to = others.get(id) ?? id;
      const again = new Map([...others, ...missing.map(one => [one.id, others.get(one.id) ?? one.id] as const)]);
      return renewed(markup, known, again).replace(/\bid="[^"]*"/, `id="${escaped(to)}"`);
    });
    now = defined(now, kept);
  }
  const markups = copy.elements.map(one => renewed(one.markup, known, others));
  const document2 = changeable(now);
  /* put in as it is, and then to where it stood on the drawing it is from */
  const named = into === undefined ? undefined : document2.byKey.get(into);
  const parent = named && isGroup(named) ? named : document2.root;
  const from = parent.children.length;
  now = applied(now, [inserted(now, parent, markups)]);
  const keys = keysAt(
    now,
    parent,
    markups.map((_, i) => from + i),
  );
  const back = inverse(matrixIn(document2, parent)) ?? IDENTITY;
  const places = new Map(
    keys.map((key, i) => [key, times(moved(by.x, by.y), times(copy.elements[i]?.matrix ?? IDENTITY, back))]),
  );
  return { text: transformed(now, places), keys };
}
/** Copies elements a little beside them, in front of what they are copies of. */
export function duplicated(text: string, keys: readonly string[], by: Point): Edited {
  const document = changeable(text);
  const last = present(chosen(document, keys).at(-1), 'the last that is chosen');
  return pasted(text, copied(text, keys), by, present(last.parent, 'last.parent').key);
}
/* puts definitions in the defs of a drawing, which is made where there is none */
function defined(text: string, markups: readonly string[]): string {
  const { root } = changeable(text);
  const defs = root.children.find(one => one.local === 'defs');
  if (defs) {
    return applied(text, [inserted(text, defs, markups)]);
  }
  const markup = `<defs>\n${markups.map(one => `  ${one.replaceAll('\n', '\n  ')}`).join('\n')}\n</defs>`;
  const first = root.children.find(one => one.drawn);
  if (!first) {
    return applied(text, [inserted(text, root, [markup])]);
  }
  const at = first.element.span.start;
  const lineStart = text.lastIndexOf('\n', at - 1) + 1;
  const indent = /^[ \t]*$/.test(text.slice(lineStart, at)) ? text.slice(lineStart, at) : '';
  return applied(text, [{ start: at, end: at, text: `${markup.replaceAll('\n', `\n${indent}`)}\n${indent}` }]);
}

/* ---- order and groups -------------------------------------------------------------------------------------------------- */

export type Ordering = 'front' | 'forward' | 'backward' | 'back';
/** Brings elements to the front of what holds them, or sends them to its back, or one step. The others keep their order,
    and what stands between them (comments, white space) its place. */
export function ordered(text: string, keys: readonly string[], to: Ordering): Edited {
  const document = changeable(text);
  const nodes = new Set(chosen(document, keys));
  const splices: Splice[] = [];
  const after = new Map<SvgNode, number[]>();
  for (const parent of new Set([...nodes].map(node => present(node.parent, 'node.parent')))) {
    const slots = parent.children.filter(one => one.drawn);
    let now = [...slots];
    const mine = now.filter(one => nodes.has(one));
    const rest = now.filter(one => !nodes.has(one));
    if (to === 'front') {
      now = [...rest, ...mine];
    } else if (to === 'back') {
      now = [...mine, ...rest];
    } else {
      const step = to === 'forward' ? -1 : 1;
      const from = to === 'forward' ? now.length - 1 : 0;
      for (let at = from; at >= 0 && at < now.length; at += step) {
        const [one, next] = [now[at], now[at - step]];
        if (one && next && nodes.has(one) && !nodes.has(next)) {
          [now[at], now[at - step]] = [next, one];
        }
      }
    }
    slots.forEach((slot, i) => {
      const one = present(now[i], 'now[i]');
      if (one !== slot) {
        splices.push({ ...slot.element.span, text: text.slice(one.element.span.start, one.element.span.end) });
      }
    });
    after.set(
      parent,
      mine.map(one => placeIn(present(slots[now.indexOf(one)], 'the slot it is in now'))),
    );
  }
  const done = applied(text, splices);
  return { text: done, keys: [...after].flatMap(([parent, places]) => keysAt(done, parent, places)) };
}

/** Puts elements of one group together in a group of their own, where the front one of them stands. */
export function grouped(text: string, keys: readonly string[]): Edited {
  const document = changeable(text);
  const nodes = chosen(document, keys);
  const last = present(nodes.at(-1), 'nodes.at(-1)');
  if (nodes.some(node => node.parent !== last.parent)) {
    throw new Error('Only elements that are in the same group are put together in a group.');
  }
  const id = newSvgId();
  const prefix = prefixOf(present(last.parent, 'last.parent').element.name);
  const holds = nodes.map(node => `  ${markupOf(text, node).replaceAll('\n', '\n  ')}`).join('\n');
  const lineStart = text.lastIndexOf('\n', last.element.span.start - 1) + 1;
  const indent = present(/^[ \t]*/.exec(text.slice(lineStart)), 'white space')[0];
  const end = text.includes('\r\n') ? '\r\n' : '\n';
  const markup = `<${prefix}g id="${id}">\n${holds}\n</${prefix}g>`.replaceAll('\n', end + indent);
  return {
    text: applied(text, [
      ...nodes.slice(0, -1).map(node => removed(text, node)),
      { ...last.element.span, text: markup },
    ]),
    keys: [id],
  };
}

/* what a group does to all it holds as one, which no element of it can take over */
const AS_ONE = ['opacity', 'clip-path', 'mask', 'filter', 'mix-blend-mode'];
/** Takes a group away and leaves what it holds, with the place and the look the group gave it. */
export function ungrouped(text: string, key: string): Edited {
  let document: SvgDocument = changeable(text);
  let node = nodeOf(document, key);
  if (!node.parent || !['g', 'a'].includes(node.local)) {
    throw new Error(`${nameOf(node)} is no group.`);
  }
  const one = AS_ONE.find(name => !['', 'none', '1', 'normal', undefined].includes(saidOf(document, node, name)));
  if (one) {
    throw new Error(
      `The group has ${one === 'opacity' ? 'an opacity' : `a ${one.replaceAll('-', ' ')}`} for all it holds as one. Take that away first.`,
    );
  }
  /* only a rule for the group itself matters here: what it says is written on what the group holds */
  const passes: Record<string, string> = {};
  const says = [
    ...document.rules
      .flatMap(rule => rule.declarations.map(declaration => declaration.name))
      .flatMap(name => {
        const value = ruledValue(document.rules, name, node.local, node.id, classesOf(attribute(node, 'class')));
        return value === undefined ? [] : [{ name, value }];
      }),
    ...node.element.attributes,
    ...declarationsOf(attribute(node, 'style') ?? ''),
  ];
  for (const { name, value } of says) {
    if (PASSED.test(name)) {
      passes[name] = value;
    }
  }
  const places = node.children.flatMap((child, at) => (child.drawn ? [at] : []));
  const outside = matrixIn(document, node.parent);
  const own = ownMatrix(document, node);
  const back = inverse(outside);
  if (!own || !back) {
    throw new Error(`${nameOf(node)} is placed by its style, which only the text of the file can change.`);
  }
  let now = text;
  if (!isIdentity(own)) {
    now = applied(now, attributesSet(now, node, { transform: null }));
    now = transformed(now, each(keysAt(now, node, places), times(times(outside, own), back)));
  }
  const reread = (): void => {
    document = readSvg(now);
    const parent = keysAt(now, present(node.parent, 'node.parent'), [placeIn(node)])[0];
    node = nodeOf(document, present(parent, 'the group'));
  };
  reread();
  now = applied(
    now,
    node.children
      .filter(child => child.drawn)
      .flatMap(child => {
        const lacks = Object.entries(passes).filter(([name]) => saidOf(document, child, name) === undefined);
        return styleSet(document, child, Object.fromEntries(lacks));
      }),
  );
  reread();
  const at = placeIn(node);
  const parent = present(node.parent, 'node.parent');
  const { span } = node.element;
  const lineStart = now.lastIndexOf('\n', span.start - 1) + 1;
  const indent = present(/^[ \t]*/.exec(now.slice(lineStart)), 'white space')[0];
  const markup = node.children.filter(child => child.drawn).map(child => markupOf(now, child));
  const end = now.includes('\r\n') ? '\r\n' : '\n';
  now = applied(now, [
    markup.length
      ? { ...span, text: markup.map(each => each.replaceAll('\n', end + indent)).join(end + indent) }
      : removed(now, node),
  ]);
  return {
    text: now,
    keys: keysAt(
      now,
      parent,
      markup.map((_, i) => at + i),
    ),
  };
}
/* the attributes a group passes on to what it holds */
const PASSED =
  /^(?:color|fill|fill-opacity|fill-rule|stroke|stroke-(?:width|opacity|linecap|linejoin|dasharray|dashoffset|miterlimit)|font-(?:family|size|weight|style|variant)|text-anchor|letter-spacing|word-spacing|visibility|marker-(?:start|mid|end)|paint-order)$/;

/* ---- lining up ---------------------------------------------------------------------------------------------------------- */

export type Alignment = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
/** Lines elements up with the box around them all, or with the drawing where there is one; boxes says where each is. */
export function aligned(text: string, boxes: ReadonlyMap<string, Box>, to: Alignment, frame?: Box): string {
  const document = changeable(text);
  const around = frame ?? (boxes.size > 1 ? boxOf([...boxes.values()]) : viewOf(document.root));
  if (!around) {
    return text;
  }
  const by = (box: Box): Point => {
    switch (to) {
      case 'left':
        return { x: around.x - box.x, y: 0 };
      case 'right':
        return { x: around.x + around.width - box.x - box.width, y: 0 };
      case 'centre':
        return { x: middleOf(around).x - middleOf(box).x, y: 0 };
      case 'top':
        return { x: 0, y: around.y - box.y };
      case 'bottom':
        return { x: 0, y: around.y + around.height - box.y - box.height };
      default:
        return { x: 0, y: middleOf(around).y - middleOf(box).y };
    }
  };
  return transformed(
    text,
    new Map(
      [...boxes].map(([key, box]) => {
        const { x, y } = by(box);
        return [key, moved(x, y)];
      }),
    ),
  );
}
/** Puts the same room between elements, across or down; the first and the last stay where they are. */
export function distributed(text: string, boxes: ReadonlyMap<string, Box>, across: boolean): string {
  const start = (box: Box): number => (across ? box.x : box.y);
  const size = (box: Box): number => (across ? box.width : box.height);
  const row = [...boxes].sort(([, a], [, b]) => start(a) - start(b));
  const [first, last] = [row[0]?.[1], row.at(-1)?.[1]];
  if (row.length < 3 || !first || !last) {
    throw new Error('Three elements or more are needed to put the same room between them.');
  }
  const taken = row.reduce((sum, [, box]) => sum + size(box), 0);
  const room = (start(last) + size(last) - start(first) - taken) / (row.length - 1);
  let at = start(first);
  return transformed(
    text,
    new Map(
      row.map(([key, box]) => {
        const by = at - start(box);
        at += size(box) + room;
        return [key, across ? moved(by, 0) : moved(0, by)];
      }),
    ),
  );
}

/* ---- the points of a shape --------------------------------------------------------------------------------------------- */

/** The path of a shape that is worked on by its points: a path, a line or a polygon; none for any other. */
export function pathOf(node: SvgNode): Segment[] | undefined {
  if (node.local === 'path') {
    const { commands, at } = readPath(attribute(node, 'd') ?? '');
    return at === undefined && commands.length ? segmentsOf(commands) : undefined;
  }
  if (node.local === 'line') {
    const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(name => lengthOf(attribute(node, name)) ?? 0);
    return [
      { type: 'M', to: { x: x1 ?? 0, y: y1 ?? 0 } },
      { type: 'L', to: { x: x2 ?? 0, y: y2 ?? 0 } },
    ];
  }
  if (node.local !== 'polyline' && node.local !== 'polygon') {
    return undefined;
  }
  const points = pointsIn(attribute(node, 'points'));
  const first = points[0];
  return first
    ? [
        ...points.map((to, i): Segment => ({ type: i ? 'L' : 'M', to })),
        ...(node.local === 'polygon' ? [{ type: 'Z', to: first } as const] : []),
      ]
    : undefined;
}
/** Writes a path back into its element, which stays what it is where that can still say it, and becomes a path else. */
export function setPath(text: string, key: string, segments: readonly Segment[]): string {
  const document = changeable(text);
  const node = nodeOf(document, key);
  const places = placesIn(document, node);
  const drawn = segments.filter(one => one.type !== 'Z');
  const straight = drawn.every((one, i) => one.type === (i ? 'L' : 'M'));
  const closes = segments.at(-1)?.type === 'Z';
  if (node.local === 'line' && straight && drawn.length === 2 && !closes) {
    const [from, to] = drawn.map(one => one.to);
    return setAttributes(text, key, {
      x1: said(from?.x ?? 0, places),
      y1: said(from?.y ?? 0, places),
      x2: said(to?.x ?? 0, places),
      y2: said(to?.y ?? 0, places),
    });
  }
  if ((node.local === 'polyline' || node.local === 'polygon') && straight && closes === (node.local === 'polygon')) {
    return setAttributes(text, key, {
      points: writePoints(
        drawn.map(one => one.to),
        places,
      ),
    });
  }
  const d = writeSegments(segments, places);
  return node.local === 'path' ? setAttributes(text, key, { d }) : asPath(text, node, d);
}
const GEOMETRY = ['x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points'];
function asPath(text: string, node: SvgNode, d: string): string {
  const gone = Object.fromEntries(
    GEOMETRY.flatMap(name => (attribute(node, name) === undefined ? [] : [[name, null]])),
  );
  return applied(text, [...attributesSet(text, node, { ...gone, d }), ...renamedTo(node, 'path')]);
}
/** Turns shapes into paths, whose points can then be worked on. */
export function toPath(text: string, keys: readonly string[]): string {
  let now = text;
  for (const key of keys) {
    const document = changeable(now);
    const node = nodeOf(document, key);
    if (!isShape(node)) {
      throw new Error(`${nameOf(node)} is no shape, so it cannot become a path.`);
    }
    if (node.local === 'path') {
      continue;
    }
    if (!GEOMETRY.every(name => name === 'points' || isPlain(attribute(node, name)))) {
      throw new Error(
        `${nameOf(node)} is placed in other units than those of the drawing, so it cannot become a path.`,
      );
    }
    const segments = pathOf(node) ?? outlineOf(node);
    now = asPath(now, node, writeSegments(segments, placesIn(document, node)));
  }
  return now;
}
/* the outline of a rectangle, a circle or an ellipse */
function outlineOf(node: SvgNode): Segment[] {
  const n = (name: string): number | undefined => lengthOf(attribute(node, name));
  const arc = (rx: number, ry: number, x: number, y: number): Segment => ({
    type: 'A',
    rx,
    ry,
    angle: 0,
    large: false,
    sweep: true,
    to: { x, y },
  });
  const line = (x: number, y: number): Segment => ({ type: 'L', to: { x, y } });
  if (node.local !== 'rect') {
    const [cx, cy] = [n('cx') ?? 0, n('cy') ?? 0];
    const rx = n('r') ?? n('rx') ?? 0;
    const ry = n('r') ?? n('ry') ?? 0;
    const start = { x: cx - rx, y: cy };
    return [
      { type: 'M', to: start },
      arc(rx, ry, cx, cy - ry),
      arc(rx, ry, cx + rx, cy),
      arc(rx, ry, cx, cy + ry),
      arc(rx, ry, cx - rx, cy),
      { type: 'Z', to: start },
    ];
  }
  const [x, y, w, h] = [n('x') ?? 0, n('y') ?? 0, n('width') ?? 0, n('height') ?? 0];
  const rx = Math.min(n('rx') ?? n('ry') ?? 0, w / 2);
  const ry = Math.min(n('ry') ?? n('rx') ?? 0, h / 2);
  const start = { x: x + rx, y };
  if (!rx || !ry) {
    const corner = { x, y };
    return [{ type: 'M', to: corner }, line(x + w, y), line(x + w, y + h), line(x, y + h), { type: 'Z', to: corner }];
  }
  return [
    { type: 'M', to: start },
    line(x + w - rx, y),
    arc(rx, ry, x + w, y + ry),
    line(x + w, y + h - ry),
    arc(rx, ry, x + w - rx, y + h),
    line(x + rx, y + h),
    arc(rx, ry, x, y + h - ry),
    line(x, y + ry),
    arc(rx, ry, x + rx, y),
    { type: 'Z', to: start },
  ];
}

/* ---- new shapes --------------------------------------------------------------------------------------------------------- */

export type NewShape =
  | ({ readonly what: 'rect' | 'ellipse' } & Box)
  | { readonly what: 'line'; readonly from: Point; readonly to: Point }
  | { readonly what: 'text'; readonly at: Point; readonly text: string; readonly size: number }
  | { readonly what: 'path'; readonly segments: readonly Segment[] };
/** The markup of a new shape, in the units of the drawing, with what it looks like. */
export function shapeMarkup(shape: NewShape, look: Readonly<Record<string, string>>, places: number): string {
  const n = (value: number): string => said(value, places);
  const written = (name: string, set: Readonly<Record<string, string>>, holds = ''): string => {
    const attributes = Object.entries({ id: newSvgId(), ...set, ...look })
      .map(([key, value]) => ` ${key}="${escaped(value)}"`)
      .join('');
    return holds ? `<${name}${attributes}>${holds}</${name}>` : `<${name}${attributes}/>`;
  };
  switch (shape.what) {
    case 'rect':
      return written('rect', { x: n(shape.x), y: n(shape.y), width: n(shape.width), height: n(shape.height) });
    case 'ellipse': {
      const [rx, ry] = [shape.width / 2, shape.height / 2];
      const middle = { cx: n(shape.x + rx), cy: n(shape.y + ry) };
      return n(rx) === n(ry)
        ? written('circle', { ...middle, r: n(rx) })
        : written('ellipse', { ...middle, rx: n(rx), ry: n(ry) });
    }
    case 'line':
      return written('line', { x1: n(shape.from.x), y1: n(shape.from.y), x2: n(shape.to.x), y2: n(shape.to.y) });
    case 'text': {
      const lines = shape.text.split('\n');
      const holds =
        lines.length === 1
          ? escaped(shape.text)
          : lines
              .map((line, i) => `<tspan x="${n(shape.at.x)}" dy="${i ? '1.2em' : '0'}">${escaped(line) || ' '}</tspan>`)
              .join('');
      return written('text', { x: n(shape.at.x), y: n(shape.at.y), 'font-size': n(shape.size) }, holds);
    }
    default:
      return written('path', { d: writeSegments(shape.segments, places) });
  }
}
/** Adds a new shape in front of what a group holds. */
export function addedShape(
  text: string,
  shape: NewShape,
  look: Readonly<Record<string, string>>,
  into?: string,
): Edited {
  const document = changeable(text);
  return added(text, [shapeMarkup(shape, look, placesIn(document, undefined))], into);
}

/* ---- the drawing itself --------------------------------------------------------------------------------------------------- */

/** Sets the part of the plane a drawing shows. Its width and height, where it says them, follow it in its proportions. */
export function setView(text: string, view: Box): string {
  const { root } = changeable(text);
  if (!(view.width > 0) || !(view.height > 0)) {
    throw new Error('A drawing is wider and higher than nothing.');
  }
  const was = viewOf(root);
  const n = (value: number): string => said(value, 3);
  const set: Record<string, string> = { viewBox: [view.x, view.y, view.width, view.height].map(n).join(' ') };
  for (const [name, now, before] of [
    ['width', view.width, was.width],
    ['height', view.height, was.height],
  ] as const) {
    const match = /^([\d.]+)\s*([a-z]*)$/i.exec((attribute(root, name) ?? '').trim());
    if (match) {
      set[name] = `${n((Number(match[1]) * now) / before)}${match[2] ?? ''}`;
    }
  }
  return applied(text, attributesSet(text, root, set));
}
/** Makes the drawing as large as what is drawn, with some room around it. */
export function fitted(text: string, box: Box | undefined, room = 0): string {
  const document = changeable(text);
  const around = box ?? boxOfDrawing(document);
  if (!around || !(around.width + around.height > 0)) {
    throw new Error('There is nothing drawn to fit the drawing to.');
  }
  return setView(text, {
    x: around.x - room,
    y: around.y - room,
    width: around.width + 2 * room,
    height: around.height + 2 * room,
  });
}

/** Markup a person pasted or the agent wrote, as the elements it is put in with: what is wrong or not taken is refused. */
export function markupsOf(markup: string, document: SvgDocument): string[] {
  const inside = markup
    .trim()
    .replace(/^<\?xml[^>]*\?>\s*/, '')
    .replace(/^<!DOCTYPE[^>]*>\s*/i, '');
  const fragment = fragmentOf(inside);
  if (fragment.fault || !fragment.root) {
    const line = placeOf(fragment.text, 0).line + (fragment.fault?.line ?? 1) - 1;
    throw new Error(
      `The markup is no well-formed XML: ${fragment.fault?.message ?? 'it holds nothing'} (line ${line})`,
    );
  }
  const wrong = [...fragment.byKey.values()].find(
    one =>
      ['script', 'foreignObject', 'iframe'].includes(one.local) ||
      one.element.attributes.some(({ name, value }) => /^on/i.test(name) || /^\s*javascript:/i.test(value)),
  );
  if (wrong) {
    throw new Error('Scripts, handlers of events and foreignObject are not put in a drawing.');
  }
  /* a whole drawing is put in as what it holds */
  const [only] = fragment.root.children;
  const from = fragment.root.children.length === 1 && only?.local === 'svg' ? only : fragment.root;
  const known = prefixesOf(document);
  /* an id the drawing has already gets another one here; what a program the drawing says nothing of wrote is left out */
  const ids = new Map([...fragment.byId.keys()].filter(id => document.byId.has(id)).map(id => [id, newSvgId()]));
  const splices = [...fragment.byKey.values()].slice(1).flatMap(node =>
    node.element.attributes.flatMap(({ name, value, span, valueSpan }): Splice[] => {
      const prefix = /^([\w-]+):/.exec(name)?.[1];
      const now = name === 'id' ? (ids.get(value) ?? value) : referring(name, value, ids);
      if (!prefix || prefix === 'xml' || known.has(prefix)) {
        return now === value ? [] : [{ ...valueSpan, text: escaped(now) }];
      }
      return [{ ...span, text: name === 'xlink:href' ? `href="${escaped(now)}"` : '' }];
    }),
  );
  const way = from === fragment.root ? [] : [0];
  const read = readSvg(applied(fragment.text, splices));
  const holds = way.length ? read.root?.children[0] : read.root;
  if (!holds?.children.length) {
    throw new Error('The markup holds no element.');
  }
  return holds.children.map(one => markupOf(read.text, one));
}

/** What a selection is called in a command: the name of the one, or how many. */
export function calledIn(document: SvgDocument, keys: readonly string[]): string {
  const nodes = topmost(document, keys);
  const [only] = nodes;
  return nodes.length === 1 && only ? nameOf(only) || kindOf(only) : `${nodes.length} elements`;
}
