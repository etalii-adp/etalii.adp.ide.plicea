/* What the agent can do with an SVG drawing. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  ELEMENT,
  ELEMENTS,
  INTO,
  LETTERS,
  LINES,
  LOOK,
  ORDERS,
  ROOMS,
  boxAround,
  boxSaid,
  boxesOf,
  changed,
  choiceArg,
  describe,
  groupArg,
  keysArg,
  lookArg,
  madeSaid,
  needed,
  nodeNamed,
  number,
  pathArg,
  placed,
  positive,
  titled,
} from './describe';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { added, changeable, setAttributes, setStyle, setText, setTitle, without } from '../../format/elements';
import { markupOf } from '../../format/write';
import { readSvg, viewOf } from '../../format/read';
import { addedShape, distributed, fitted, markupsOf, setView } from '../../format/edit';
import { middleOf, moved, said, scaled, turned } from '../../format/matrix';
import { segmentsOf } from '../../format/path';
import { aligned, duplicated, grouped, ordered, ungrouped } from '../../format/arrange';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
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
    'move_elements',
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
    'resize_elements',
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
    'turn_elements',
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
    'arrange_elements',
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
    'group_elements',
    'Puts elements that are in the same group together in a group of their own.',
    { elements: ELEMENTS, name: { type: 'string', maxLength: 200, description: 'What the group is called.' } },
    ['elements'],
    (doc, args) => {
      const now = grouped(doc, keysArg(changeable(doc), args, 'elements'));
      return changed(doc, titled(now, args), 'Group elements', `Grouped as ${madeSaid(now)}.`);
    },
  ),
  fn(
    'ungroup_element',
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
    'duplicate_elements',
    'Copies elements, each copy so far from what it is a copy of.',
    { elements: ELEMENTS, dx: number('How far to the right.'), dy: number('How far down.') },
    ['elements', 'dx', 'dy'],
    (doc, args) => {
      const keys = keysArg(changeable(doc), args, 'elements');
      const now = duplicated(doc, keys, { x: needed(args, 'dx'), y: needed(args, 'dy') });
      return changed(doc, now.text, 'Copy elements', `Copied: ${madeSaid(now)}.`);
    },
  ),
  fn(
    'remove_elements',
    'Removes elements, a group with all it holds.',
    { elements: ELEMENTS },
    ['elements'],
    (doc, args) => {
      const keys = keysArg(changeable(doc), args, 'elements');
      return changed(doc, without(doc, keys), 'Remove elements', `Removed ${keys.join(', ')}.`);
    },
  ),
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
