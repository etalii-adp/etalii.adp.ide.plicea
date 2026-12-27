/* How the agent states what a node has, and the functions that add nodes. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Args, type Doc, colourOf, copyOf, modeOf, nodeNamed, position, quoted, text } from './describe';
import {
  COLOURS,
  MODE_LABELS,
  NOTE_COLOURS,
  NOTE_SIZE,
  TEXT_MODES,
  addChild,
  isTextMode,
  moveTo,
  nodeAt,
  pathOf,
  placeOf,
} from '../../client/operations';
import type { MindNode } from '../../document';
import { drop } from '../../../../../../core/platform/drop';
import { present } from '../../../../../../core/platform/present';
import { MOST_IMPORTED, importEach, refusedSaid } from '../../../../../../core/platform/service/agent-kit';

export const fn = (
  name: string,
  description: string,
  properties: AgentFunction<Doc>['parameters']['properties'],
  required: string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({ name, description, parameters: { type: 'object', properties, required }, run });

export const NODE = {
  type: 'string',
  description: 'A node: its id, or its text where no other node has that text. The central topic is a node too.',
} as const;
export const POSITION = {
  type: 'integer',
  minimum: 0,
  description:
    'Its place among the branches of the node it is under, 0 for the first; after the last where none is given.',
} as const;
export const MODE = {
  type: 'string',
  enum: ['', ...TEXT_MODES],
  description: `Its text mode: ${TEXT_MODES.map(mode => `${mode} (${MODE_LABELS[mode]})`).join(', ')}; compact shows its text on one line cut short, expanded on one line as long as it is, multiline wrapped over as many lines as it takes. "" shows it in the map's text mode.`,
} as const;
export const NOTE = { type: 'string', description: 'A note of the map, by its id.' } as const;
export const NOTE_COLOUR = {
  type: 'string',
  enum: [...NOTE_COLOURS],
  description: 'The colour of the note.',
} as const;
export const PLACE = (axis: 'x' | 'y') =>
  ({
    type: 'number',
    description: `Where its top left corner is, in pixels from the middle of the central topic, ${axis === 'x' ? 'to the right (less than 0 to the left)' : 'down (less than 0 up)'}.`,
  }) as const;
export const SIZE = (side: 'width' | 'height') =>
  ({
    type: 'integer',
    minimum: NOTE_SIZE.least[side],
    maximum: NOTE_SIZE.most,
    description: `Its ${side} in pixels.`,
  }) as const;
export const COLOUR = {
  type: 'string',
  description: `Its own colour: one of ${COLOURS.join(', ')}, or a value as #rrggbb; "" takes it away, and it has the colour of its branch.`,
} as const;

/* sets what a node says besides its text, as given: an empty text takes a note, a link or a colour away */
export function setDetails(node: MindNode, args: Args): string[] {
  const said: string[] = [];
  for (const key of ['note', 'link'] as const) {
    const value = args[key];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== 'string') {
      throw new Error(`${key} is a text; "" takes it away.`);
    }
    if (value.trim()) {
      node[key] = value.trim();
    } else {
      drop(node, key);
    }
    said.push(value.trim() ? `its ${key} set` : `its ${key} taken away`);
  }
  const colour = colourOf(args);
  if (colour !== undefined) {
    if (colour) {
      node.colour = colour;
    } else {
      delete node.colour;
    }
    said.push(colour ? `coloured ${colour}` : 'its own colour taken away');
  }
  const mode = modeOf(args);
  if (mode !== undefined) {
    if (isTextMode(mode)) {
      node.mode = mode;
    } else {
      delete node.mode;
    }
    said.push(mode ? `text mode ${mode}` : "shown in the map's text mode");
  }
  return said;
}

export const adding: ReadonlyArray<AgentFunction<Doc>> = [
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
      mode: MODE,
    },
    ['parent', 'text'],
    (before, args) => {
      const doc = copyOf(before);
      const parent = nodeNamed(doc, text(args, 'parent'));
      const said = text(args, 'text');
      const place = position(args);
      const last = addChild(doc, parent, said);
      const path = place === undefined ? last : moveTo(doc, last, place);
      const details = setDetails(present(nodeAt(doc, path), 'nodeAt(doc, path)'), args);
      const added = present(nodeAt(doc, path), 'nodeAt(doc, path)');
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
      if (!texts.length || texts.some(one => typeof one !== 'string' || !one.trim())) {
        throw new Error('texts is a list of texts that are not empty, one at least.');
      }
      const ids = (texts as string[]).map(
        one =>
          present(nodeAt(doc, addChild(doc, parent, one.trim())), 'nodeAt(doc, addChild(doc, parent, one.trim()))').id,
      );
      return {
        document: doc,
        said: `Added ${ids.length} node${ids.length === 1 ? '' : 's'} under ${quoted(nodeAt(doc, parent))}: ${(texts as string[]).map((one, at) => `"${one.trim()}" (id ${ids[at]})`).join(', ')}.`,
        label: `Add ${ids.length} under ${present(nodeAt(doc, parent), 'nodeAt(doc, parent)').text}`,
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
            mode: MODE,
          },
          required: ['text'],
        },
      },
    },
    ['nodes'],
    (before, args) => {
      const doc = copyOf(before);
      const named = text(args, 'parent', true);
      const first = named
        ? present(
            present(nodeAt(doc, nodeNamed(doc, named)), 'nodeAt(doc, nodeNamed(doc, named))').id,
            "present(nodeAt(doc, nodeNamed(doc, named)), 'nodeAt(doc, ...",
          )
        : present(doc.root.id, 'doc.root.id');
      const keys = new Map<string, string>();
      const { taken, refused } = importEach(args, 'nodes', entry => {
        const said = text(entry, 'text');
        const key = text(entry, 'key', true);
        if (key && keys.has(key)) {
          throw new Error(`the key "${key}" is an earlier node's already.`);
        }
        const own = text(entry, 'parent', true);
        const parent = !own
          ? present(pathOf(doc, first), 'pathOf(doc, first)')
          : keys.has(own)
            ? present(
                pathOf(doc, present(keys.get(own), 'keys.get(own)')),
                "pathOf(doc, present(keys.get(own), 'keys.get(own)'))",
              )
            : nodeNamed(doc, own);
        /* what it says besides its text is checked before anything is added */
        setDetails({ text: said }, entry);
        const node = present(nodeAt(doc, addChild(doc, parent, said)), 'nodeAt(doc, addChild(doc, parent, said))');
        setDetails(node, entry);
        if (key) {
          keys.set(key, present(node.id, 'node.id'));
        }
      });
      return {
        document: doc,
        said: [`Imported ${taken} node${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} node${taken === 1 ? '' : 's'}`,
      };
    },
  ),
];
