/* What the agent is told of a mind map, and how it names a node and a note. */
import type { MindMapDocument, MindNode } from '../../document';
import {
  COLOURS,
  COLOUR_VALUE,
  NOTE_COLOURS,
  NOTE_LONGEST,
  NOTE_SIZE,
  TEXT_MODES,
  isTextMode,
  mapMode,
  newNodeId,
  noteOf,
} from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';

export type Doc = MindMapDocument;
export type Args = Readonly<Record<string, unknown>>;

/* a copy of a document, which a function changes and answers, every node of it with an id */
export function copyOf(doc: Doc): Doc {
  const copy = structuredClone(doc);
  const named = (node: MindNode): void => {
    node.id ??= newNodeId();
    for (const child of node.children ?? []) {
      named(child);
    }
  };
  named(copy.root);
  return copy;
}

export const text = (args: Args, name: string, optional = false): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (optional && (value === undefined || value === null || value === '')) {
    return '';
  }
  throw new Error(`${name} is a text that is not empty.`);
};
/* a place among siblings, counted from 0; undefined where none was given */
export const position = (args: Args): number | undefined => {
  const value = args.position;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return value;
  }
  throw new Error('position is a whole number from 0: the place among the siblings, 0 for the first.');
};
/* a colour a node can have: one of the palette, or a value as #rrggbb; '' takes the node's own colour away */
export const colourOf = (args: Args): string | undefined => {
  const value = args.colour;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (value === '' || (COLOURS as readonly string[]).includes(value))) {
    return value;
  }
  if (typeof value === 'string' && COLOUR_VALUE.test(value)) {
    return value.toLowerCase();
  }
  throw new Error(`colour is one of ${COLOURS.join(', ')}, a value as #rrggbb, or "" to take it away.`);
};

/* a text mode, where one was given: one of the three, or "" for none of its own (a node shows in the map's) */
export const modeOf = (args: Args): string | undefined => {
  const value = args.mode;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (value === '' || isTextMode(value)) {
    return value;
  }
  throw new Error(`mode is one of ${TEXT_MODES.join(', ')}, or "" to show it in the map's mode.`);
};
/* a number of pixels, where one was given */
export const pixels = (args: Args, name: string): number | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  throw new Error(`${name} is a number of pixels.`);
};
/* a size of a note, where one was given, within what a note can be */
export const noteSize = (args: Args, name: 'width' | 'height'): number | undefined => {
  const value = pixels(args, name);
  const least = NOTE_SIZE.least[name];
  if (value !== undefined && (value < least || value > NOTE_SIZE.most)) {
    throw new Error(`${name} is from ${least} to ${NOTE_SIZE.most} pixels.`);
  }
  return value;
};
/* the colour of a note, where one was given */
export const noteColour = (args: Args): string | undefined => {
  const value = args.colour;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (NOTE_COLOURS as readonly string[]).includes(value)) {
    return value;
  }
  throw new Error(`colour is one of ${NOTE_COLOURS.join(', ')}.`);
};
/* the text of a note, where one was given */
export const noteText = (args: Args): string | undefined => {
  const value = args.text;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error('text is the text of the note, in Markdown.');
  }
  if (value.length > NOTE_LONGEST) {
    throw new Error(`text is ${NOTE_LONGEST} characters at most.`);
  }
  return value;
};
/* the id of a note of the map */
export function noteNamed(doc: Doc, args: Args): string {
  const id = text(args, 'note');
  if (noteOf(doc, id)) {
    return id;
  }
  const ids = (doc.notes ?? []).map(note => note.id);
  throw new Error(
    ids.length ? `No note has the id "${id}". The notes are: ${ids.join(', ')}.` : 'The map has no notes.',
  );
}

/* every node of a map with its path, in the order an outline reads them */
export function everyNode(doc: Doc): Array<{ path: string; node: MindNode }> {
  const all: Array<{ path: string; node: MindNode }> = [];
  const walk = (node: MindNode, path: string): void => {
    all.push({ path, node });
    (node.children ?? []).forEach((child, place) => {
      walk(child, `${path}.${place}`);
    });
  };
  walk(doc.root, 'r');
  return all;
}
/* the path of a node, by its id or its text (case aside); refused where none or two have it */
export function nodeNamed(doc: Doc, named: string): string {
  const all = everyNode(doc);
  const byId = all.find(one => one.node.id === named);
  if (byId) {
    return byId.path;
  }
  const lower = named.toLowerCase();
  const found = all.filter(one => one.node.text.toLowerCase() === lower);
  if (found.length === 1) {
    return nth(found, 0).path;
  }
  if (found.length > 1) {
    throw new Error(`${found.length} nodes say "${named}": name one by its id.`);
  }
  const texts = all.map(one => `"${one.node.text}"`);
  const listed =
    texts.length > 40 ? `${texts.slice(0, 40).join(', ')} and ${texts.length - 40} more` : texts.join(', ');
  throw new Error(`No node says "${named}". The nodes are: ${listed}.`);
}
export const quoted = (node: MindNode | undefined): string => `"${node?.text ?? '?'}"`;

/* the map in words: its central topic, and its nodes as an outline, each under the one it is indented under */
export function describe(doc: Doc): string {
  const lines: string[] = [];
  const all = everyNode(doc);
  lines.push(
    `Central topic: "${doc.root.text}"${doc.root.id ? ` (id ${doc.root.id})` : ''}${doc.root.mode ? `, text mode ${doc.root.mode}` : ''}${doc.root.note ? `, note: ${JSON.stringify(doc.root.note)}` : ''}`,
    `Text mode of the map: ${mapMode(doc)} (a node without a text mode of its own shows in it)`,
    '',
    `Nodes (${all.length - 1}), each indented under the node it is under, in their order among their siblings (position 0 first); a node has the colour of the branch it is in unless it says its own:`,
  );
  if (all.length === 1) {
    lines.push('- none yet');
  }
  for (const { path, node } of all.slice(1)) {
    const depth = path.split('.').length - 2;
    const bits = [
      node.id ? `id ${node.id}` : '',
      node.colour ? `colour ${node.colour}` : '',
      node.folded ? 'folded' : '',
      node.mode ? `text mode ${node.mode}` : '',
      node.note ? `note: ${JSON.stringify(node.note)}` : '',
      node.link ? `link: ${node.link}` : '',
    ].filter(Boolean);
    lines.push(`${'  '.repeat(depth)}- "${node.text}"${bits.length ? ` (${bits.join(', ')})` : ''}`);
  }
  /* the notes, where it has any: a map without says nothing of them, as add_note tells how one is added */
  const notes = doc.notes ?? [];
  if (notes.length) {
    lines.push(
      '',
      `Notes on the map (${notes.length}), each placed by its top left corner, in pixels from the middle of the central topic (x to the right, y down):`,
      ...notes.map(
        note =>
          `- id ${note.id}, ${note.colour}, at ${note.x}, ${note.y}, ${note.width} × ${note.height}${note.author ? `, added by ${note.author}` : ''}: ${JSON.stringify(note.text)}`,
      ),
    );
  }
  return lines.join('\n');
}
