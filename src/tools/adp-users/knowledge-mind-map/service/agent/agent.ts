/* What the mind map offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the map in words, as an
   outline of its nodes, and the functions that add, change, move and take away its nodes, a node moved with everything
   under it, to another place among its siblings or under another node. A node is named by its id, or by its text where
   no other node has that text. Every node a function answers has an id, as a node a person adds has one (spec 102), so
   that the agent can name it by its id afterwards and a map that is shared moves that one node. Nothing here reads a
   disk. */
import type { AgentForm, AgentFunction } from '../../../../../core/platform/service/agent';
import type { MindMapDocument, MindNode } from '../../document';
import {
  addChild,
  COLOUR_VALUE,
  COLOURS,
  moveTo,
  moveUnder,
  newNodeId,
  nodeAt,
  parentOf,
  pathOf,
  placeOf,
  remove,
  whyNotUnder,
} from '../../client/operations';
import { importEach, MOST_IMPORTED, refusedSaid, withMeta } from '../../../../../core/platform/service/agent-kit';
import { meta } from './meta';

type Doc = MindMapDocument;
type Args = Readonly<Record<string, unknown>>;

/* a copy of a document, which a function changes and answers, every node of it with an id */
function copyOf(doc: Doc): Doc {
  const copy = structuredClone(doc);
  const named = (node: MindNode): void => {
    node.id ??= newNodeId();
    for (const child of node.children ?? []) named(child);
  };
  named(copy.root);
  return copy;
}

const text = (args: Args, name: string, optional = false): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (optional && (value === undefined || value === null || value === '')) return '';
  throw new Error(`${name} is a text that is not empty.`);
};
/* a place among siblings, counted from 0; undefined where none was given */
const position = (args: Args): number | undefined => {
  const value = args.position;
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  throw new Error('position is a whole number from 0: the place among the siblings, 0 for the first.');
};
/* a colour a node can have: one of the palette, or a value as #rrggbb; '' takes the node's own colour away */
const colourOf = (args: Args): string | undefined => {
  const value = args.colour;
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && (value === '' || (COLOURS as readonly string[]).includes(value))) return value;
  if (typeof value === 'string' && COLOUR_VALUE.test(value)) return value.toLowerCase();
  throw new Error(`colour is one of ${COLOURS.join(', ')}, a value as #rrggbb, or "" to take it away.`);
};

/* every node of a map with its path, in the order an outline reads them */
function everyNode(doc: Doc): { path: string; node: MindNode }[] {
  const all: { path: string; node: MindNode }[] = [];
  const walk = (node: MindNode, path: string): void => {
    all.push({ path, node });
    (node.children ?? []).forEach((child, place) => walk(child, `${path}.${place}`));
  };
  walk(doc.root, 'r');
  return all;
}
/* the path of a node, by its id or its text (case aside); refused where none or two have it */
function nodeNamed(doc: Doc, named: string): string {
  const all = everyNode(doc);
  const byId = all.find(one => one.node.id === named);
  if (byId) return byId.path;
  const lower = named.toLowerCase();
  const found = all.filter(one => one.node.text.toLowerCase() === lower);
  if (found.length === 1) return found[0].path;
  if (found.length > 1) throw new Error(`${found.length} nodes say "${named}": name one by its id.`);
  const texts = all.map(one => `"${one.node.text}"`);
  const listed =
    texts.length > 40 ? `${texts.slice(0, 40).join(', ')} and ${texts.length - 40} more` : texts.join(', ');
  throw new Error(`No node says "${named}". The nodes are: ${listed}.`);
}
const quoted = (node: MindNode | undefined): string => `"${node?.text ?? '?'}"`;

/* the map in words: its central topic, and its nodes as an outline, each under the one it is indented under */
export function describe(doc: Doc): string {
  const lines: string[] = [];
  const all = everyNode(doc);
  lines.push(
    `Central topic: "${doc.root.text}"${doc.root.id ? ` (id ${doc.root.id})` : ''}${doc.root.note ? `, note: ${JSON.stringify(doc.root.note)}` : ''}`,
    '',
    `Nodes (${all.length - 1}), each indented under the node it is under, in their order among their siblings (position 0 first); a node has the colour of the branch it is in unless it says its own:`,
  );
  if (all.length === 1) lines.push('- none yet');
  for (const { path, node } of all.slice(1)) {
    const depth = path.split('.').length - 2;
    const bits = [
      node.id ? `id ${node.id}` : '',
      node.colour ? `colour ${node.colour}` : '',
      node.folded ? 'folded' : '',
      node.note ? `note: ${JSON.stringify(node.note)}` : '',
      node.link ? `link: ${node.link}` : '',
    ].filter(Boolean);
    lines.push(`${'  '.repeat(depth)}- "${node.text}"${bits.length ? ` (${bits.join(', ')})` : ''}`);
  }
  return lines.join('\n');
}

const fn = (
  name: string,
  description: string,
  properties: AgentFunction<Doc>['parameters']['properties'],
  required: string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({ name, description, parameters: { type: 'object', properties, required }, run });

const NODE = {
  type: 'string',
  description: 'A node: its id, or its text where no other node has that text. The central topic is a node too.',
} as const;
const POSITION = {
  type: 'integer',
  minimum: 0,
  description:
    'Its place among the branches of the node it is under, 0 for the first; after the last where none is given.',
} as const;
const COLOUR = {
  type: 'string',
  description: `Its own colour: one of ${COLOURS.join(', ')}, or a value as #rrggbb; "" takes it away, and it has the colour of its branch.`,
} as const;

/* sets what a node says besides its text, as given: an empty text takes a note, a link or a colour away */
function setDetails(node: MindNode, args: Args): string[] {
  const said: string[] = [];
  for (const key of ['note', 'link'] as const) {
    const value = args[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string') throw new Error(`${key} is a text; "" takes it away.`);
    if (value.trim()) node[key] = value.trim();
    else delete node[key];
    said.push(value.trim() ? `its ${key} set` : `its ${key} taken away`);
  }
  const colour = colourOf(args);
  if (colour !== undefined) {
    if (colour) node.colour = colour;
    else delete node.colour;
    said.push(colour ? `coloured ${colour}` : 'its own colour taken away');
  }
  return said;
}

export const functions: readonly AgentFunction<Doc>[] = [
  fn(
    'add_node',
    'Adds a node under another node: a branch of the central topic, or of any node under it. The node it goes under is unfolded to show it.',
    {
      parent: NODE,
      text: { type: 'string', description: 'What the node says: a few words.' },
      position: POSITION,
      note: { type: 'string', description: 'A longer note, which shows where the pointer rests on the node.' },
      link: { type: 'string', description: 'A link to another document or an https address.' },
      colour: COLOUR,
    },
    ['parent', 'text'],
    (before, args) => {
      const doc = copyOf(before);
      const parent = nodeNamed(doc, text(args, 'parent'));
      const said = text(args, 'text');
      const place = position(args);
      const last = addChild(doc, parent, said);
      const path = place === undefined ? last : moveTo(doc, last, place);
      const details = setDetails(nodeAt(doc, path)!, args);
      const added = nodeAt(doc, path)!;
      return {
        document: doc,
        said: `Added "${said}" (id ${added.id}) under ${quoted(nodeAt(doc, parent))} at position ${placeOf(path)}${details.length ? `, ${details.join(', ')}` : ''}.`,
        label: `Add ${said}`,
      };
    },
  ),
  fn(
    'add_nodes',
    'Adds several nodes under one node at once, in the order given, after its last branch.',
    {
      parent: NODE,
      texts: { type: 'array', items: { type: 'string' }, description: 'What each node says, in their order.' },
    },
    ['parent', 'texts'],
    (before, args) => {
      const doc = copyOf(before);
      const parent = nodeNamed(doc, text(args, 'parent'));
      const texts = Array.isArray(args.texts) ? args.texts : [];
      if (!texts.length || texts.some(one => typeof one !== 'string' || !one.trim()))
        throw new Error('texts is a list of texts that are not empty, one at least.');
      const ids = (texts as string[]).map(one => nodeAt(doc, addChild(doc, parent, one.trim()))!.id);
      return {
        document: doc,
        said: `Added ${ids.length} node${ids.length === 1 ? '' : 's'} under ${quoted(nodeAt(doc, parent))}: ${(texts as string[]).map((one, at) => `"${one.trim()}" (id ${ids[at]})`).join(', ')}.`,
        label: `Add ${ids.length} under ${nodeAt(doc, parent)!.text}`,
      };
    },
  ),
  fn(
    'import_nodes',
    `Imports many nodes at once, in the order given, as one change: a whole outline, each node under a node of the map or under one earlier in the list, after its last branch. A node that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, with its place in the list and why, and the others are imported. ${MOST_IMPORTED} at most in one call.`,
    {
      parent: {
        ...NODE,
        description:
          'The node every node of the list goes under where it names no parent of its own; the central topic where none is given.',
      },
      nodes: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The nodes to import, each after the node it goes under.',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string', description: 'What the node says: a few words.' },
            key: {
              type: 'string',
              description:
                'A name of your own for it, unique in this list, by which a later node of the list names it as its parent.',
            },
            parent: {
              ...NODE,
              description:
                'The node it goes under: one of the map (its id or text), or the key of one earlier in this list.',
            },
            note: { type: 'string', description: 'A longer note, which shows where the pointer rests on the node.' },
            link: { type: 'string', description: 'A link to another document or an https address.' },
            colour: COLOUR,
          },
          required: ['text'],
        },
      },
    },
    ['nodes'],
    (before, args) => {
      const doc = copyOf(before);
      const named = text(args, 'parent', true);
      const first = named ? nodeAt(doc, nodeNamed(doc, named))!.id! : doc.root.id!;
      const keys = new Map<string, string>();
      const { taken, refused } = importEach(args, 'nodes', entry => {
        const said = text(entry, 'text');
        const key = text(entry, 'key', true);
        if (key && keys.has(key)) throw new Error(`the key "${key}" is an earlier node's already.`);
        const own = text(entry, 'parent', true);
        const parent = !own ? pathOf(doc, first)! : keys.has(own) ? pathOf(doc, keys.get(own)!)! : nodeNamed(doc, own);
        /* what it says besides its text is checked before anything is added */
        setDetails({ text: said }, entry);
        const node = nodeAt(doc, addChild(doc, parent, said))!;
        setDetails(node, entry);
        if (key) keys.set(key, node.id!);
      });
      return {
        document: doc,
        said: [`Imported ${taken} node${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} node${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  fn(
    'change_node',
    'Changes what a node says, its note, its link, its own colour, or whether it is folded (its branches hidden). What is not given stays as it is.',
    {
      node: NODE,
      text: { type: 'string', description: 'What it says now.' },
      note: { type: 'string', description: 'Its note; "" takes it away.' },
      link: { type: 'string', description: 'Its link; "" takes it away.' },
      colour: COLOUR,
      folded: { type: 'boolean', description: 'Whether its branches are hidden; only a node that has branches folds.' },
    },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const path = nodeNamed(doc, text(args, 'node'));
      const node = nodeAt(doc, path)!;
      const was = node.text;
      const said: string[] = [];
      const renamed = text(args, 'text', true);
      if (renamed && renamed !== was) {
        node.text = renamed;
        said.push(`it says "${renamed}"`);
      }
      said.push(...setDetails(node, args));
      if (args.folded !== undefined && args.folded !== null) {
        if (typeof args.folded !== 'boolean') throw new Error('folded is true or false.');
        if (args.folded && !node.children?.length) throw new Error(`"${was}" has no branches to fold.`);
        if (path === 'r' && args.folded) throw new Error('The central topic does not fold.');
        if (args.folded) node.folded = true;
        else delete node.folded;
        said.push(args.folded ? 'folded' : 'unfolded');
      }
      if (!said.length) throw new Error('Say what to change: text, note, link, colour or folded.');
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
      if (path === 'r') throw new Error('The central topic does not move: it is under no node.');
      const node = nodeAt(doc, path)!;
      const named = text(args, 'parent', true);
      const place = position(args);
      if (!named && place === undefined) throw new Error('Say where it goes: a parent, a position, or both.');
      const under = named ? nodeNamed(doc, named) : parentOf(path);
      const why = whyNotUnder(doc, path, under);
      if (why) throw new Error(why.replace('A node', `"${node.text}"`));
      const wasUnder = nodeAt(doc, parentOf(path))!;
      const moved =
        under === parentOf(path) ? moveTo(doc, path, place ?? Infinity) : moveUnder(doc, path, under, place);
      const parent = nodeAt(doc, parentOf(moved))!;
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
      if (path === 'r') throw new Error('The central topic stays: change what it says instead.');
      const node = nodeAt(doc, path)!;
      const count = everyNode({ root: node }).length - 1;
      remove(doc, path);
      return {
        document: doc,
        said: `Took "${node.text}" away${count ? `, with the ${count} node${count === 1 ? '' : 's'} under it` : ''}.`,
        label: `Remove ${node.text}`,
      };
    },
  ),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Doc).root === 'object' &&
  (value as Doc).root !== null &&
  typeof (value as Doc).root.text === 'string';

export const agent: AgentForm<Doc> = {
  name: 'mind_map',
  about:
    'A mind map collects ideas around one central topic: every other node is under one node, the central topic or another, as a tree; a node says a few words, and may have a note, a link and a colour of its own (otherwise it has the colour of its branch). The branches of the central topic are drawn half to its right and half to its left; a node may be folded, its branches hidden. Read a map before you change it. Name a node by its id where you can. Moving a node takes everything under it along.',
  read: source => {
    const doc: unknown = source.trim() ? JSON.parse(source) : { root: { text: 'Central topic' } };
    if (!isDocument(doc)) throw new Error('A mind map has a central topic.');
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};
