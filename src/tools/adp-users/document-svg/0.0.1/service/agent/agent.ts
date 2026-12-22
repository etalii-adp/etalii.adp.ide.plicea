/* What an SVG drawing offers the agent a person set (src/core/platform/service/agent.ts): its elements in words, each
   with its key, its name, where it is and what it looks like, and the functions that change it as the Toolbox, the
   Properties and the context menu of the designer do, through the same operations (format/edit.ts). Every parameter is of
   its own type; markup is a text of SVG, which is what the drawing is made of, and what runs is refused in it. Each
   change answers what it made, by its keys, and what is wrong afterwards. Nothing here reads a disk. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import {
  added,
  addedShape,
  aligned,
  changeable,
  distributed,
  duplicated,
  fitted,
  grouped,
  markupsOf,
  ordered,
  setAttributes,
  setStyle,
  setText,
  setTitle,
  setView,
  ungrouped,
  without,
  type Edited,
} from '../../format/edit';
import { findingsOf } from '../../format/findings';
import { boxOfNode, linesOf, sizeOf } from '../../format/geometry';
import { boxOf, middleOf, moved, said, scaled, turned, type Box, type Matrix } from '../../format/matrix';
import { readPath, segmentsOf } from '../../format/path';
import { isGroup, kindOf, nameOf, readSvg, valueOf, viewOf, type SvgDocument, type SvgNode } from '../../format/read';
import { isPaint } from '../../format/style';
import { each, topmost, transformed } from '../../format/transform';
import { markupOf } from '../../format/write';
import { meta } from './meta';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* what arrange does */
const ORDERS = ['front', 'forward', 'backward', 'back'] as const;
const LINES = ['left', 'centre', 'right', 'top', 'middle', 'bottom'] as const;
const ROOMS = ['same_room_across', 'same_room_down'] as const;

/* the parameters several functions share */
const ELEMENT: AgentParameter = {
  type: 'string',
  description: 'An element, by its key as read_drawing lists it: its id, or its place as @2.0 where it has none.',
};
const ELEMENTS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  maxItems: 500,
  description: 'Elements, by their keys as read_drawing lists them.',
};
const INTO: AgentParameter = {
  type: 'string',
  description: 'The group to put it in, by its key; the drawing itself where not given.',
};
const number = (description: string): AgentParameter => ({ type: 'number', description });
const PAINT = 'A colour by its name or as #rrggbb, url(#id) for a gradient of the file, or none.';
const LOOK = {
  fill: { type: 'string', maxLength: 200, description: `What it is filled with. ${PAINT}` },
  stroke: { type: 'string', maxLength: 200, description: `What its line is drawn with. ${PAINT}` },
  stroke_width: { type: 'number', minimum: 0, description: 'How wide its line is, in the units of the drawing.' },
  opacity: { type: 'number', minimum: 0, maximum: 1, description: 'How much shows of it: 1 all, 0 nothing.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;
const LETTERS = {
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
function keysArg(document: SvgDocument, args: Args, name: string): string[] {
  const keys = textsArg(args, name);
  if (!keys.length) {
    throw new Error(`${name} names one element at least.`);
  }
  return keys.map(key => nodeNamed(document, key).key);
}
function nodeNamed(document: SvgDocument, key: string): SvgNode {
  const node = document.byKey.get(key);
  if (!node?.drawn || !node.parent) {
    throw new Error(`The drawing has no element "${key}". read_drawing lists the key of each.`);
  }
  return node;
}
function groupArg(document: SvgDocument, args: Args): string | undefined {
  const key = textArg(args, 'into', true);
  if (key && !isGroup(nodeNamed(document, key))) {
    throw new Error(`"${key}" is no group.`);
  }
  return key || undefined;
}
function choiceArg<T extends string>(args: Args, name: string, among: readonly T[]): T {
  const found = among.find(one => one === args[name]);
  if (!found) {
    throw new Error(`${name} is one of ${among.join(', ')}.`);
  }
  return found;
}
const needed = (args: Args, name: string): number => {
  const value = numberArg(args, name);
  if (value === undefined) {
    throw new Error(`${name} is a number.`);
  }
  return value;
};
const positive = (args: Args, name: string): number => {
  const value = needed(args, name);
  if (value <= 0) {
    throw new Error(`${name} is more than 0.`);
  }
  return value;
};
/* what a look says, as the properties of SVG; only what is given */
function lookArg(args: Args): Record<string, string> {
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
const boxesOf = (document: SvgDocument, keys: readonly string[]): Map<string, Box> =>
  new Map(
    keys.flatMap(key => {
      const box = boxOfNode(document, nodeNamed(document, key));
      return box ? [[key, box] as const] : [];
    }),
  );
function boxAround(document: SvgDocument, keys: readonly string[]): Box {
  const box = boxOf([...boxesOf(document, keys).values()]);
  if (!box) {
    throw new Error('What is named draws nothing, so it has no size.');
  }
  return box;
}

const boxSaid = (box: Box | undefined): string =>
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
function changed(doc: Doc, now: Doc, label: string, what: string): AgentDone<Doc> {
  const before = new Set(findingsOf(readSvg(doc)).map(one => one.message));
  const problems = findingsOf(readSvg(now)).filter(one => !before.has(one.message));
  return {
    document: now,
    label,
    said: problems.length ? `${what} Problems now: ${problems.map(one => one.message).join(' ')}` : what,
  };
}
const madeSaid = (now: Edited): string => {
  const document = readSvg(now.text);
  return now.keys.map(key => elementSaid(document, present(document.byKey.get(key), 'what was made'))).join('; ');
};
/* what is done by a matrix to some elements, each of which is said with where it is then */
function placed(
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

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_drawing',
    'Reads the drawing: its page, its elements by their keys from the back to the front, each with its name, place, size, fill and line, what is defined to be used, and what is wrong in it. With a group, only what that holds.',
    { group: { type: 'string', description: 'A group, by its key; the whole drawing where not given.' } },
    [],
    (doc, args) => ({ said: describe(doc, textArg(args, 'group', true) || undefined) }),
  ),
  fn(
    'read_element',
    'Reads one element as the SVG it is written as.',
    { element: ELEMENT },
    ['element'],
    (doc, args) => {
      const document = changeable(doc);
      const markup = markupOf(doc, nodeNamed(document, textArg(args, 'element')));
      return { said: markup.length > 20000 ? `${markup.slice(0, 20000)}\n(cut off here)` : markup };
    },
  ),
  fn(
    'add_shape',
    'Adds a rectangle, an ellipse (a circle where it is as wide as high) or a line in front of what is there.',
    {
      shape: { type: 'string', enum: ['rectangle', 'ellipse', 'line'], description: 'What to add.' },
      x: number('Its left side; of a line, where it starts.'),
      y: number('Its top; of a line, where it starts.'),
      width: number('Its width; of a line, how far to the right it ends, which may be less than 0.'),
      height: number('Its height; of a line, how far down it ends, which may be less than 0.'),
      corners: { type: 'number', minimum: 0, description: 'How round the corners of a rectangle are.' },
      name: { type: 'string', maxLength: 200, description: 'What it is called.' },
      ...LOOK,
      into: INTO,
    },
    ['shape', 'x', 'y', 'width', 'height'],
    (doc, args) => {
      const document = changeable(doc);
      const shape = choiceArg(args, 'shape', ['rectangle', 'ellipse', 'line']);
      const [x, y] = [needed(args, 'x'), needed(args, 'y')];
      const into = groupArg(document, args);
      const line = Math.max(viewOf(document.root).width, viewOf(document.root).height) / 200;
      const look = lookArg(args);
      const corners = numberArg(args, 'corners') ?? 0;
      const now =
        shape === 'line'
          ? addedShape(
              doc,
              { what: 'line', from: { x, y }, to: { x: x + needed(args, 'width'), y: y + needed(args, 'height') } },
              { stroke: 'black', 'stroke-width': said(line, 2), ...look },
              into,
            )
          : addedShape(
              doc,
              {
                what: shape === 'ellipse' ? 'ellipse' : 'rect',
                x,
                y,
                width: positive(args, 'width'),
                height: positive(args, 'height'),
              },
              { ...(shape === 'rectangle' && corners > 0 ? { rx: said(corners, 3) } : {}), ...look },
              into,
            );
      return changed(doc, titled(now, args), `Add ${shape}`, `Added ${madeSaid(now)}.`);
    },
  ),
  fn(
    'add_path',
    'Adds a path from its data (M, L, H, V, C, S, Q, T, A and Z, absolute or relative) in front of what is there.',
    {
      d: { type: 'string', minLength: 1, maxLength: 100000, description: 'The data of the path, as d of SVG has it.' },
      name: { type: 'string', maxLength: 200, description: 'What it is called.' },
      ...LOOK,
      into: INTO,
    },
    ['d'],
    (doc, args) => {
      const document = changeable(doc);
      const segments = segmentsOf(pathArg(args));
      const now = addedShape(doc, { what: 'path', segments }, lookArg(args), groupArg(document, args));
      return changed(doc, titled(now, args), 'Add path', `Added ${madeSaid(now)}.`);
    },
  ),
  fn(
    'add_text',
    'Adds a text in front of what is there. A new line starts a line of its own.',
    {
      text: { type: 'string', minLength: 1, maxLength: 10000, description: 'What it says.' },
      x: number('Where it starts, or its middle or end where align says so.'),
      y: number('The line its letters stand on.'),
      ...LOOK,
      ...LETTERS,
      into: INTO,
    },
    ['text', 'x', 'y'],
    (doc, args) => {
      const document = changeable(doc);
      const { 'font-size': size, ...look } = lookArg(args);
      const now = addedShape(
        doc,
        {
          what: 'text',
          at: { x: needed(args, 'x'), y: needed(args, 'y') },
          text: textArg(args, 'text'),
          size:
            size === undefined
              ? Math.max(viewOf(document.root).width, viewOf(document.root).height) / 30
              : Number(size),
        },
        { 'font-family': 'sans-serif', ...look },
        groupArg(document, args),
      );
      return changed(doc, now.text, 'Add text', `Added ${madeSaid(now)}.`);
    },
  ),
  fn(
    'add_markup',
    'Adds elements written as SVG in front of what is there, in the units of the page: any shapes, groups, texts, and defs with gradients they use. A script, an event handler and foreignObject are refused, and a picture or a font from elsewhere is not shown.',
    {
      markup: { type: 'string', minLength: 1, maxLength: 200000, description: 'One or more elements of SVG.' },
      into: INTO,
    },
    ['markup'],
    (doc, args) => {
      const document = changeable(doc);
      const markups = markupsOf(textArg(args, 'markup'), document);
      const now = added(doc, markups, groupArg(document, args));
      const read = readSvg(now.text);
      const drawn = now.keys.filter(key => read.byKey.get(key)?.drawn);
      return changed(
        doc,
        now.text,
        'Add elements',
        `Added ${madeSaid({ text: now.text, keys: drawn }) || 'definitions'}.`,
      );
    },
  ),
  fn(
    'set_look',
    'Sets what elements look like: fill, line, opacity, and the letters of texts. Only what is given changes. A group passes it on to what it holds.',
    { elements: ELEMENTS, ...LOOK, ...LETTERS },
    ['elements'],
    (doc, args) => {
      const look = lookArg(args);
      if (!Object.keys(look).length) {
        throw new Error('Say what to set: fill, stroke, stroke_width, opacity, font_family, font_size, bold or align.');
      }
      const keys = keysArg(changeable(doc), args, 'elements');
      const now = setStyle(doc, keys, look);
      return changed(doc, now, 'Set look', `Set: ${madeSaid({ text: now, keys })}.`);
    },
  ),
  fn(
    'move',
    'Moves elements: by so far (dx and dy), or together to a place, which their top left corner then has (x and y).',
    {
      elements: ELEMENTS,
      dx: number('How far to the right.'),
      dy: number('How far down.'),
      x: number('Where their left side goes.'),
      y: number('Where their top goes.'),
    },
    ['elements'],
    (doc, args) =>
      placed(doc, args, 'Moved', (document, keys) => {
        const [x, y, dx, dy] = ['x', 'y', 'dx', 'dy'].map(name => numberArg(args, name));
        if (x === undefined && y === undefined && dx === undefined && dy === undefined) {
          throw new Error('Say how far to move them (dx, dy) or where to (x, y).');
        }
        const box = boxAround(document, keys);
        return moved(x === undefined ? (dx ?? 0) : x - box.x, y === undefined ? (dy ?? 0) : y - box.y);
      }),
  ),
  fn(
    'resize',
    'Resizes elements together, their top left corner staying where it is. With only a width or only a height they keep their proportions.',
    { elements: ELEMENTS, width: number('Their width then.'), height: number('Their height then.') },
    ['elements'],
    (doc, args) =>
      placed(doc, args, 'Resized', (document, keys) => {
        const box = boxAround(document, keys);
        const width = args.width === undefined || args.width === null ? undefined : positive(args, 'width');
        const height = args.height === undefined || args.height === null ? undefined : positive(args, 'height');
        if (width === undefined && height === undefined) {
          throw new Error('Say the width, the height or both.');
        }
        const across = width !== undefined && box.width ? width / box.width : undefined;
        const down = height !== undefined && box.height ? height / box.height : undefined;
        return scaled(across ?? down ?? 1, down ?? across ?? 1, box);
      }),
  ),
  fn(
    'turn',
    'Turns elements about their middle, or flips them.',
    {
      elements: ELEMENTS,
      degrees: number('How far to the right, less than 0 to the left.'),
      flip: { type: 'string', enum: ['left_right', 'top_bottom'], description: 'Which sides change places.' },
    },
    ['elements'],
    (doc, args) =>
      placed(doc, args, 'Turned', (document, keys) => {
        const about = middleOf(boxAround(document, keys));
        const degrees = numberArg(args, 'degrees');
        if (args.flip === undefined || args.flip === null) {
          if (degrees === undefined) {
            throw new Error('Say how many degrees to turn them, or which way to flip them.');
          }
          return turned(degrees, about);
        }
        return choiceArg(args, 'flip', ['left_right', 'top_bottom']) === 'left_right'
          ? scaled(-1, 1, about)
          : scaled(1, -1, about);
      }),
  ),
  fn(
    'arrange',
    'Orders elements among those of their group (front, forward, backward, back), or lines them up: with each other where there are several, with the page where there is one; or puts the same room between three or more.',
    {
      elements: ELEMENTS,
      how: { type: 'string', enum: [...ORDERS, ...LINES, ...ROOMS], description: 'What to do with them.' },
    },
    ['elements', 'how'],
    (doc, args) => {
      const document = changeable(doc);
      const how = choiceArg(args, 'how', [...ORDERS, ...LINES, ...ROOMS]);
      const keys = keysArg(document, args, 'elements');
      const order = ORDERS.find(one => one === how);
      if (order) {
        const now = ordered(doc, keys, order);
        return changed(doc, now.text, 'Order elements', `Ordered: ${now.keys.join(', ')}.`);
      }
      const boxes = boxesOf(document, keys);
      const line = LINES.find(one => one === how);
      const now = line ? aligned(doc, boxes, line) : distributed(doc, boxes, how === 'same_room_across');
      return changed(doc, now, 'Line up elements', `Lined up: ${madeSaid({ text: now, keys })}.`);
    },
  ),
  fn(
    'group',
    'Puts elements that are in the same group together in a group of their own.',
    { elements: ELEMENTS, name: { type: 'string', maxLength: 200, description: 'What the group is called.' } },
    ['elements'],
    (doc, args) => {
      const now = grouped(doc, keysArg(changeable(doc), args, 'elements'));
      return changed(doc, titled(now, args), 'Group elements', `Grouped as ${madeSaid(now)}.`);
    },
  ),
  fn(
    'ungroup',
    'Takes a group away and leaves what it held, looking the same.',
    { element: ELEMENT },
    ['element'],
    (doc, args) => {
      const now = ungrouped(doc, nodeNamed(changeable(doc), textArg(args, 'element')).key);
      return changed(doc, now.text, 'Ungroup elements', `Taken apart: ${now.keys.join(', ')}.`);
    },
  ),
  fn(
    'set_path',
    'Sets the data of a path, in its own units.',
    {
      element: ELEMENT,
      d: { type: 'string', minLength: 1, maxLength: 100000, description: 'The data of the path, as d of SVG has it.' },
    },
    ['element', 'd'],
    (doc, args) => {
      const node = nodeNamed(changeable(doc), textArg(args, 'element'));
      if (node.local !== 'path') {
        throw new Error(`"${node.key}" is no path.`);
      }
      pathArg(args);
      const now = setAttributes(doc, node.key, { d: textArg(args, 'd') });
      return changed(doc, now, 'Set path', `Set: ${madeSaid({ text: now, keys: [node.key] })}.`);
    },
  ),
  fn(
    'set_text',
    'Sets what a text says. A new line starts a line of its own.',
    { element: ELEMENT, text: { type: 'string', minLength: 1, maxLength: 10000, description: 'What it says.' } },
    ['element', 'text'],
    (doc, args) => {
      const { key } = nodeNamed(changeable(doc), textArg(args, 'element'));
      const now = setText(doc, key, textArg(args, 'text'));
      return changed(doc, now, 'Set text', `Set: ${madeSaid({ text: now, keys: [key] })}.`);
    },
  ),
  fn(
    'set_name',
    'Names an element, as the title a browser shows for it. An empty name takes it away.',
    { element: ELEMENT, name: { type: 'string', maxLength: 200, description: 'What it is called.' } },
    ['element', 'name'],
    (doc, args) => {
      const { key } = nodeNamed(changeable(doc), textArg(args, 'element'));
      const name = textArg(args, 'name', true);
      return changed(
        doc,
        setTitle(doc, key, name),
        'Name element',
        name ? `${key} is called "${name}".` : `${key} has no name.`,
      );
    },
  ),
  fn(
    'duplicate',
    'Copies elements, each copy so far from what it is a copy of.',
    { elements: ELEMENTS, dx: number('How far to the right.'), dy: number('How far down.') },
    ['elements', 'dx', 'dy'],
    (doc, args) => {
      const keys = keysArg(changeable(doc), args, 'elements');
      const now = duplicated(doc, keys, { x: needed(args, 'dx'), y: needed(args, 'dy') });
      return changed(doc, now.text, 'Copy elements', `Copied: ${madeSaid(now)}.`);
    },
  ),
  fn('remove', 'Removes elements, a group with all it holds.', { elements: ELEMENTS }, ['elements'], (doc, args) => {
    const keys = keysArg(changeable(doc), args, 'elements');
    return changed(doc, without(doc, keys), 'Remove elements', `Removed ${keys.join(', ')}.`);
  }),
  fn(
    'set_page',
    'Sets the part of the plane the page of the drawing shows, or fits it to what is drawn, with room around it.',
    {
      width: { type: 'number', minimum: 0, description: 'How wide the page is.' },
      height: { type: 'number', minimum: 0, description: 'How high the page is.' },
      x: number('Its left side; where not given it stays.'),
      y: number('Its top; where not given it stays.'),
      fit: { type: 'boolean', description: 'Whether to fit the page to what is drawn instead.' },
      room: { type: 'number', minimum: 0, description: 'How much room to leave around what is drawn, with fit.' },
    },
    [],
    (doc, args) => {
      const view = viewOf(changeable(doc).root);
      if (args.fit === true) {
        const now = fitted(doc, undefined, Math.max(0, numberArg(args, 'room') ?? 0));
        return changed(doc, now, 'Fit page', `The page is ${boxSaid(viewOf(changeable(now).root))}.`);
      }
      const now = setView(doc, {
        x: numberArg(args, 'x') ?? view.x,
        y: numberArg(args, 'y') ?? view.y,
        width: numberArg(args, 'width') ?? view.width,
        height: numberArg(args, 'height') ?? view.height,
      });
      return changed(doc, now, 'Set page', `The page is ${boxSaid(viewOf(changeable(now).root))}.`);
    },
  ),
];

/* what was made, with the name it was given */
function titled(now: Edited, args: Args): string {
  const name = textArg(args, 'name', true);
  return name ? now.keys.reduce((text, key) => setTitle(text, key, name), now.text) : now.text;
}
/* the commands of a path's data, which is refused where it cannot be read to its end */
function pathArg(args: Args): ReturnType<typeof readPath>['commands'] {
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

export const agent: AgentForm<Doc> = {
  name: 'svg',
  about:
    'An SVG drawing is a file of Scalable Vector Graphics: shapes, paths, texts, pictures and groups on a page, x growing to the right and y down. Read it with read_drawing first; it names each element by its key, its id or its place (@2.0), which changes when elements are added, removed or ordered, so read it again after that. Draw a whole picture with add_markup in one go, and use the other functions to change what is there: they keep everything else of the file as it was written. The file is a plain SVG that other programs read, so give what matters a name.',
  read: source => source,
  write: doc => doc,
  describe: doc => describe(doc),
  functions: withMeta(functions, meta),
};
