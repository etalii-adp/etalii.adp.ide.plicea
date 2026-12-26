/* What the agent is told of an SVG drawing, and how it names an element, a colour and a place. */
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import { type SvgDocument, type SvgNode, isGroup, kindOf, nameOf, readSvg, valueOf, viewOf } from '../../format/read';
import { numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { isPaint } from '../../format/style';
import { type Box, type Matrix, boxOf, said } from '../../format/matrix';
import { boxOfNode, linesOf, sizeOf } from '../../format/geometry';
import { findingsOf } from '../../format/findings';
import { type Edited, changeable, setTitle } from '../../format/elements';
import { present } from '../../../../../../core/platform/present';
import { each, topmost, transformed } from '../../format/transform';
import { readPath } from '../../format/path';

export type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* what arrange does */
export const ORDERS = ['front', 'forward', 'backward', 'back'] as const;
export const LINES = ['left', 'centre', 'right', 'top', 'middle', 'bottom'] as const;
export const ROOMS = ['same_room_across', 'same_room_down'] as const;

/* the parameters several functions share */
export const ELEMENT: AgentParameter = {
  type: 'string',
  description: 'An element, by its key as read_drawing lists it: its id, or its place as @2.0 where it has none.',
};
export const ELEMENTS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  maxItems: 500,
  description: 'Elements, by their keys as read_drawing lists them.',
};
export const INTO: AgentParameter = {
  type: 'string',
  description: 'The group to put it in, by its key; the drawing itself where not given.',
};
export const number = (description: string): AgentParameter => ({ type: 'number', description });
const PAINT = 'A colour by its name or as #rrggbb, url(#id) for a gradient of the file, or none.';
export const LOOK = {
  fill: { type: 'string', maxLength: 200, description: `What it is filled with. ${PAINT}` },
  stroke: { type: 'string', maxLength: 200, description: `What its line is drawn with. ${PAINT}` },
  stroke_width: { type: 'number', minimum: 0, description: 'How wide its line is, in the units of the drawing.' },
  opacity: { type: 'number', minimum: 0, maximum: 1, description: 'How much shows of it: 1 all, 0 nothing.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;
export const LETTERS = {
  font_family: {
    type: 'string',
    maxLength: 200,
    description: 'The typeface of a text, as sans-serif or Georgia, serif.',
  },
  font_size: { type: 'number', minimum: 0, description: 'The size of the letters of a text.' },
  bold: { type: 'boolean', description: 'Whether the letters of a text are bold.' },
  align: { type: 'string', enum: ['start', 'middle', 'end'], description: 'Which part of a text its x is.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;

/* the keys a parameter names, each of which is an element on the drawing */
export function keysArg(document: SvgDocument, args: Args, name: string): string[] {
  const keys = textsArg(args, name);
  if (!keys.length) {
    throw new Error(`${name} names one element at least.`);
  }
  return keys.map(key => nodeNamed(document, key).key);
}
/* The element an argument of the agent names. */
export function nodeNamed(document: SvgDocument, key: string): SvgNode {
  const node = document.byKey.get(key);
  if (!node?.drawn || !node.parent) {
    throw new Error(`The drawing has no element "${key}". read_drawing lists the key of each.`);
  }
  return node;
}
/* The group an argument of the agent names. */
export function groupArg(document: SvgDocument, args: Args): string | undefined {
  const key = textArg(args, 'into', true);
  if (key && !isGroup(nodeNamed(document, key))) {
    throw new Error(`"${key}" is no group.`);
  }
  return key || undefined;
}
/* An argument of the agent that is one of a few words. */
export function choiceArg<T extends string>(args: Args, name: string, among: readonly T[]): T {
  const found = among.find(one => one === args[name]);
  if (!found) {
    throw new Error(`${name} is one of ${among.join(', ')}.`);
  }
  return found;
}
export const needed = (args: Args, name: string): number => {
  const value = numberArg(args, name);
  if (value === undefined) {
    throw new Error(`${name} is a number.`);
  }
  return value;
};
export const positive = (args: Args, name: string): number => {
  const value = needed(args, name);
  if (value <= 0) {
    throw new Error(`${name} is more than 0.`);
  }
  return value;
};
/* what a look says, as the properties of SVG; only what is given */
export function lookArg(args: Args): Record<string, string> {
  const look: Record<string, string> = {};
  for (const name of ['fill', 'stroke'] as const) {
    const value = textArg(args, name, true);
    if (value && !isPaint(value)) {
      throw new Error(`${name} "${value}" is no colour. ${PAINT}`);
    }
    if (value) {
      look[name] = value;
    }
  }
  const width = numberArg(args, 'stroke_width');
  const opacity = numberArg(args, 'opacity');
  const size = numberArg(args, 'font_size');
  if ((width ?? 0) < 0 || (size ?? 1) <= 0 || (opacity ?? 0) < 0 || (opacity ?? 0) > 1) {
    throw new Error('stroke_width is 0 or more, font_size more than 0, and opacity from 0 to 1.');
  }
  const family = textArg(args, 'font_family', true);
  const { bold } = args;
  if (bold !== undefined && bold !== null && typeof bold !== 'boolean') {
    throw new Error('bold is true or false.');
  }
  return {
    ...look,
    ...(width === undefined ? {} : { 'stroke-width': said(width, 4) }),
    ...(opacity === undefined ? {} : { opacity: said(opacity, 3) }),
    ...(size === undefined ? {} : { 'font-size': said(size, 3) }),
    ...(family ? { 'font-family': family } : {}),
    ...(typeof bold === 'boolean' ? { 'font-weight': bold ? 'bold' : 'normal' } : {}),
    ...(args.align === undefined || args.align === null
      ? {}
      : { 'text-anchor': choiceArg(args, 'align', ['start', 'middle', 'end']) }),
  };
}
export const boxesOf = (document: SvgDocument, keys: readonly string[]): Map<string, Box> =>
  new Map(
    keys.flatMap(key => {
      const box = boxOfNode(document, nodeNamed(document, key));
      return box ? [[key, box] as const] : [];
    }),
  );
/* The box around elements. */
export function boxAround(document: SvgDocument, keys: readonly string[]): Box {
  const box = boxOf([...boxesOf(document, keys).values()]);
  if (!box) {
    throw new Error('What is named draws nothing, so it has no size.');
  }
  return box;
}

export const boxSaid = (box: Box | undefined): string =>
  box ? `at (${said(box.x, 2)}, ${said(box.y, 2)}), ${said(box.width, 2)} × ${said(box.height, 2)}` : 'draws nothing';
/* an element in a line: its key, its name, where it is and what it looks like */
function elementSaid(document: SvgDocument, node: SvgNode): string {
  const name = nameOf(node);
  const look = ['fill', 'stroke']
    .map(property => `${property} ${valueOf(document, node, property)}`)
    .concat(node.local === 'text' ? [`font-size ${valueOf(document, node, 'font-size')}`] : [])
    .join(', ');
  const text = node.local === 'text' ? ` says ${JSON.stringify(linesOf(node).join('\n'))}` : '';
  return `${node.key}: ${kindOf(node)}${name === kindOf(node) ? '' : ` "${name}"`}${text}, ${boxSaid(boxOfNode(document, node))}${isGroup(node) ? '' : `, ${look}`}`;
}
/* no more elements than this are said at once, so that a map or a plan does not fill what the agent can read */
const MOST = 300;
const problemsOf = (document: SvgDocument): string[] =>
  findingsOf(document).map(finding => `${finding.severity}: ${finding.message} (line ${finding.line})`);

/** The drawing in words: its page, its elements by their keys from the back to the front, and what is wrong in it. */
export function describe(doc: Doc, into?: string): string {
  const document = readSvg(doc);
  const { root, fault } = document;
  if (fault || root?.local !== 'svg') {
    return `The file cannot be read as an SVG. ${problemsOf(document).join(' ')} Change it as text first.`;
  }
  const view = viewOf(root);
  const size = sizeOf(root);
  const lines: string[] = [];
  let left = MOST;
  const list = (node: SvgNode, indent: string): void => {
    for (const child of node.children.filter(one => one.drawn)) {
      if (left-- > 0) {
        lines.push(`${indent}- ${elementSaid(document, child)}`);
      }
      list(child, `${indent}  `);
    }
  };
  list(into === undefined ? root : nodeNamed(document, into), '');
  const paints = [...document.byId].filter(([, node]) =>
    ['linearGradient', 'radialGradient', 'pattern', 'symbol', 'clipPath', 'mask', 'filter', 'marker'].includes(
      node.local,
    ),
  );
  const problems = problemsOf(document);
  return [
    `An SVG drawing. Its page shows ${said(view.width, 2)} × ${said(view.height, 2)} units from (${said(view.x, 2)}, ${said(view.y, 2)}); x grows to the right and y down. Elsewhere it is shown as ${said(size.width, 1)} × ${said(size.height, 1)} pixels.`,
    lines.length ? 'Its elements, from the back to the front:' : 'It holds nothing yet.',
    ...lines,
    ...(left < 0 ? [`and ${-left} more; read_drawing with a group lists what that holds.`] : []),
    ...(paints.length
      ? [`Defined to be used: ${paints.map(([id, node]) => `#${id} (${node.local})`).join(', ')}.`]
      : []),
    ...(problems.length ? ['Problems:', ...problems.slice(0, 20).map(one => `- ${one}`)] : []),
  ].join('\n');
}

/* the text after a change, and what is said of it: what it did, and what is wrong now that was not before */
export function changed(doc: Doc, now: Doc, label: string, what: string): AgentDone<Doc> {
  const before = new Set(findingsOf(readSvg(doc)).map(one => one.message));
  const problems = findingsOf(readSvg(now)).filter(one => !before.has(one.message));
  return {
    document: now,
    label,
    said: problems.length ? `${what} Problems now: ${problems.map(one => one.message).join(' ')}` : what,
  };
}
export const madeSaid = (now: Edited): string => {
  const document = readSvg(now.text);
  return now.keys.map(key => elementSaid(document, present(document.byKey.get(key), 'what was made'))).join('; ');
};
/* what is done by a matrix to some elements, each of which is said with where it is then */
export function placed(
  doc: Doc,
  args: Args,
  label: string,
  by: (document: SvgDocument, keys: string[]) => Matrix,
): AgentDone<Doc> {
  const document = changeable(doc);
  const keys = topmost(document, keysArg(document, args, 'elements')).map(node => node.key);
  const now = transformed(doc, each(keys, by(document, keys)));
  return changed(doc, now, label, `${label}: ${madeSaid({ text: now, keys })}.`);
}

/* what was made, with the name it was given */
export function titled(now: Edited, args: Args): string {
  const name = textArg(args, 'name', true);
  return name ? now.keys.reduce((text, key) => setTitle(text, key, name), now.text) : now.text;
}
/* the commands of a path's data, which is refused where it cannot be read to its end */
export function pathArg(args: Args): ReturnType<typeof readPath>['commands'] {
  const d = textArg(args, 'd');
  const { commands, at } = readPath(d);
  if (at !== undefined || !commands.length) {
    throw new Error(
      `The path cannot be read from "${d
        .slice(at ?? 0)
        .trim()
        .slice(0, 40)}" on.`,
    );
  }
  return commands;
}
