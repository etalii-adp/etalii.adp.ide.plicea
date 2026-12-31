/* What the mind map offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the map in words, as an
   outline of its nodes, and the functions that add, change, move and take away its nodes, a node moved with everything
   under it, to another place among its siblings or under another node. A node is named by its id, or by its text where
   no other node has that text. Every node a function answers has an id, as a node a person adds has one (spec 102), so
   that the agent can name it by its id afterwards and a map that is shared moves that one node. Nothing here reads a
   disk. The functions set a node's text mode and the map's too, and add, change and take away the notes of the map. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  copyOf,
  describe,
  everyNode,
  modeOf,
  nodeNamed,
  noteColor,
  noteNamed,
  noteSize,
  noteText,
  pixels,
  position,
  quoted,
  text,
} from './describe';
import { COLOR, MODE, NODE, NOTE, NOTE_COLOR, PLACE, POSITION, SIZE, adding, fn, setDetails } from './adding-functions';
import { perhaps, present } from '../../../../../../core/platform/present';
import {
  MODE_LABELS,
  NOTE_COLORS,
  TEXT_MODES,
  addNote,
  changeNote,
  isTextMode,
  moveTo,
  moveUnder,
  nodeAt,
  noteOf,
  parentOf,
  placeOf,
  remove,
  removeNote,
  setMapMode,
  whyNotUnder,
} from '../../format/operations';
import { hierarchyText } from '../../format/hierarchy-text';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { meta } from './meta';
import { spelledNow } from '../../../../../../core/platform/texts/former-keys';

const reading: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_hierarchy',
    'Answers the text of a node and of every node under it, folded ones too, as Copy Hierarchy of its context menu puts it on the clipboard: a line for each node, further in for each level, behind the bullet of its level. It changes nothing and does not touch the clipboard.',
    { node: { ...NODE, description: `${NODE.description} The central topic where none is given.` } },
    [],
    (doc, args) => {
      const named = text(args, 'node', true);
      const path = named ? nodeNamed(doc, named) : 'r';
      return { said: hierarchyText(present(nodeAt(doc, path), 'nodeAt(doc, path)')) };
    },
  ),
];

const changing: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'change_node',
    'Changes what a node says, its note, its link, its own color, its text mode, or whether it is folded (its branches hidden). What is not given stays as it is.',
    {
      node: NODE,
      text: { type: 'string', description: 'What it says now.' },
      note: { type: 'string', description: 'Its note; "" takes it away.' },
      link: { type: 'string', description: 'Its link; "" takes it away.' },
      color: COLOR,
      mode: MODE,
      folded: { type: 'boolean', description: 'Whether its branches are hidden; only a node that has branches folds.' },
    },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const path = nodeNamed(doc, text(args, 'node'));
      const node = present(nodeAt(doc, path), 'nodeAt(doc, path)');
      const was = node.text;
      const said: string[] = [];
      const renamed = text(args, 'text', true);
      if (renamed && renamed !== was) {
        node.text = renamed;
        said.push(`it says "${renamed}"`);
      }
      said.push(...setDetails(node, args));
      if (args.folded !== undefined && args.folded !== null) {
        if (typeof args.folded !== 'boolean') {
          throw new Error('folded is true or false.');
        }
        if (args.folded && !node.children?.length) {
          throw new Error(`"${was}" has no branches to fold.`);
        }
        if (path === 'r' && args.folded) {
          throw new Error('The central topic does not fold.');
        }
        if (args.folded) {
          node.folded = true;
        } else {
          delete node.folded;
        }
        said.push(args.folded ? 'folded' : 'unfolded');
      }
      if (!said.length) {
        throw new Error('Say what to change: text, note, link, color, mode or folded.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  fn(
    'move_node',
    'Moves a node with everything under it: under another node (its new parent), or to another place among its siblings, or both. The node keeps its id. A node cannot go under itself or under one of its own branches, and the central topic does not move.',
    {
      node: NODE,
      parent: {
        ...NODE,
        description: 'The node it goes under; where none is given, it stays under the node it is under.',
      },
      position: POSITION,
    },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const path = nodeNamed(doc, text(args, 'node'));
      if (path === 'r') {
        throw new Error('The central topic does not move: it is under no node.');
      }
      const node = present(nodeAt(doc, path), 'nodeAt(doc, path)');
      const named = text(args, 'parent', true);
      const place = position(args);
      if (!named && place === undefined) {
        throw new Error('Say where it goes: a parent, a position, or both.');
      }
      const under = named ? nodeNamed(doc, named) : parentOf(path);
      const why = whyNotUnder(doc, path, under);
      if (why) {
        throw new Error(why.replace('A node', `"${node.text}"`));
      }
      const wasUnder = present(nodeAt(doc, parentOf(path)), 'nodeAt(doc, parentOf(path))');
      const moved =
        under === parentOf(path) ? moveTo(doc, path, place ?? Infinity) : moveUnder(doc, path, under, place);
      const parent = present(nodeAt(doc, parentOf(moved)), 'nodeAt(doc, parentOf(moved))');
      return {
        document: doc,
        said:
          parent === wasUnder
            ? `Moved "${node.text}" to position ${placeOf(moved)} under ${quoted(parent)}.`
            : `Moved "${node.text}" from under ${quoted(wasUnder)} to under ${quoted(parent)}, at position ${placeOf(moved)}${node.children?.length ? `, with everything under it` : ''}.`,
        label: `Move ${node.text}`,
      };
    },
  ),
  fn(
    'remove_node',
    'Takes a node away, with everything under it. The central topic stays.',
    { node: NODE },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const path = nodeNamed(doc, text(args, 'node'));
      if (path === 'r') {
        throw new Error('The central topic stays: change what it says instead.');
      }
      const node = present(nodeAt(doc, path), 'nodeAt(doc, path)');
      const count = everyNode({ root: node }).length - 1;
      remove(doc, path);
      return {
        document: doc,
        said: `Took "${node.text}" away${count ? `, with the ${count} node${count === 1 ? '' : 's'} under it` : ''}.`,
        label: `Remove ${node.text}`,
      };
    },
  ),
  fn(
    'set_map_text_mode',
    'Sets the text mode of the map, which every node without a text mode of its own shows its text in: compact (one line, cut short where it is long), expanded (one line, as long as it is) or multiline (wrapped over as many lines as it takes).',
    { mode: { type: 'string', enum: [...TEXT_MODES], description: 'The text mode of the map.' } },
    ['mode'],
    (before, args) => {
      const mode = modeOf(args);
      if (!mode || !isTextMode(mode)) {
        throw new Error(`mode is one of ${TEXT_MODES.join(', ')}.`);
      }
      const doc = copyOf(before);
      setMapMode(doc, mode);
      return {
        document: doc,
        said: `The map shows its nodes ${MODE_LABELS[mode].toLowerCase()} now, but those with a text mode of their own.`,
        label: `Text mode ${MODE_LABELS[mode]}`,
      };
    },
  ),
  fn(
    'add_note',
    'Adds a note to the map, as a note on a canvas: a text in Markdown (**bold**, *italic*, - bullets, - [ ] checkboxes) in a box of its own beside the nodes, in a color. It belongs to no node.',
    {
      text: { type: 'string', description: 'What the note says, in Markdown.' },
      color: NOTE_COLOR,
      x: PLACE('x'),
      y: PLACE('y'),
      width: SIZE('width'),
      height: SIZE('height'),
    },
    ['text'],
    (before, args) => {
      const doc = copyOf(before);
      const said = noteText(args) ?? '';
      const count = doc.notes?.length ?? 0;
      /* where none is given: above the map, in a row of the notes added so */
      const x = pixels(args, 'x') ?? -330 + (count % 4) * 240;
      const y = pixels(args, 'y') ?? -260 - Math.floor(count / 4) * 170;
      const id = addNote(
        doc,
        { x, y },
        {
          text: said,
          color: noteColor(args) ?? NOTE_COLORS[0],
          author: 'Agent',
          ...(noteSize(args, 'width') !== undefined ? { width: noteSize(args, 'width') } : {}),
          ...(noteSize(args, 'height') !== undefined ? { height: noteSize(args, 'height') } : {}),
        },
      );
      const note = present(noteOf(doc, id), 'noteOf(doc, id)');
      return {
        document: doc,
        said: `Added a ${note.color} note (id ${id}) at ${note.x}, ${note.y}, ${note.width} × ${note.height}.`,
        label: 'Add a note',
      };
    },
  ),
  fn(
    'change_note',
    'Changes a note of the map: its text, its color, where it is or how large. What is not given stays as it is.',
    {
      note: NOTE,
      text: { type: 'string', description: 'What it says now, in Markdown.' },
      color: NOTE_COLOR,
      x: PLACE('x'),
      y: PLACE('y'),
      width: SIZE('width'),
      height: SIZE('height'),
    },
    ['note'],
    (before, args) => {
      const doc = copyOf(before);
      const id = noteNamed(doc, args);
      const what = {
        text: noteText(args),
        color: noteColor(args),
        x: pixels(args, 'x'),
        y: pixels(args, 'y'),
        width: noteSize(args, 'width'),
        height: noteSize(args, 'height'),
      };
      const given = Object.entries(what).filter(([, value]) => value !== undefined);
      if (!given.length) {
        throw new Error('Say what to change: text, color, x, y, width or height.');
      }
      changeNote(doc, id, Object.fromEntries(given));
      return {
        document: doc,
        said: `Changed the note ${id}: ${given.map(([name]) => name).join(', ')}.`,
        label: 'Change a note',
      };
    },
  ),
  fn('remove_note', 'Takes a note of the map away.', { note: NOTE }, ['note'], (before, args) => {
    const doc = copyOf(before);
    const id = noteNamed(doc, args);
    removeNote(doc, id);
    return { document: doc, said: `Took the note ${id} away.`, label: 'Remove a note' };
  }),
];

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...reading, ...adding, ...changing];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Doc).root === 'object' &&
  perhaps<unknown>((value as Doc).root) !== null &&
  typeof (value as Doc).root.text === 'string';

export const agent: AgentForm<Doc> = {
  name: 'mind_map',
  about:
    "A mind map collects ideas around one central topic: every other node is under one node, the central topic or another, as a tree; a node says a few words, and may have a note, a link and a color of its own (otherwise it has the color of its branch). A node shows its text in a text mode, its own or the map's: compact, expanded or multiline. Beside its nodes a map has notes, as a canvas has: texts in Markdown in boxes of their own, placed from the middle of the central topic. The branches of the central topic are drawn half to its right and half to its left; a node may be folded, its branches hidden. Read a map before you change it. Name a node by its id where you can. Moving a node takes everything under it along.",
  read: source => {
    const doc: unknown = source.trim() ? spelledNow(JSON.parse(source)) : { root: { text: 'Central topic' } };
    if (!isDocument(doc)) {
      throw new Error('A mind map has a central topic.');
    }
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};
