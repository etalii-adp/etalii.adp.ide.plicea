/* Pastes, duplicates, orders, groups and aligns the elements of an SVG drawing. */
import { attributesSet, fragmentOf, inserted, markupOf, newSvgId, referring, removed, styleSet } from './write';
import { type Splice, applied, escaped } from '../../../../libraries/library-xml/0.0.1/public';
import {
  type SvgDocument,
  type SvgNode,
  attribute,
  isGroup,
  matrixIn,
  nameOf,
  ownMatrix,
  prefixOf,
  readSvg,
  saidOf,
  viewOf,
} from './read';
import { type CopiedSvg, type Edited, changeable, chosen, copied, keysAt, nodeOf, placeIn } from './elements';
import { type Box, IDENTITY, type Point, boxOf, inverse, isIdentity, middleOf, moved, times } from './matrix';
import { each, transformed } from './transform';
import { present } from '../../../../../core/platform/present';
import { classesOf, declarationsOf, ruledValue } from './style';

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
export const prefixesOf = (document: SvgDocument): Set<string> =>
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
