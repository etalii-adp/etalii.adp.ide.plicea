/* What the agent a person set may do with the notes of a diagram (src/core/platform/notes/notes.ts): read them where the
   document is described, add one, change one and take one away. Every tool whose documents keep notes has the same
   functions, which withNotes adds to its own. */
import type { AgentForm, AgentFunction, AgentFunctionMeta, AgentParameter } from '../agent';
import { agentFunction, numberArg, textArg, withMeta } from '../agent-kit';
import {
  NOTE_COLORS,
  NOTE_LONGEST,
  NOTE_SIZE,
  type NoteChange,
  type NotesIn,
  overNotes,
  placeOver,
  withNoteAdded,
  withNoteChanged,
  withoutNotes,
} from '../../notes/notes';
import { present } from '../../present';

type Args = Readonly<Record<string, unknown>>;

const NOTE: AgentParameter = { type: 'string', description: 'A note, by its id.' };
const COLOR: AgentParameter = { type: 'string', enum: [...NOTE_COLORS], description: 'The color of the note.' };
const TEXT: AgentParameter = {
  type: 'string',
  description: 'What the note says, in Markdown: **bold**, *italic*, - bullets, - [ ] checkboxes.',
};
/** Where one x of a note is no pixel: what it is, as "minutes", counted from where, and the x a note without a place
    gets in a document. */
export interface NotesAcross {
  readonly unit: string;
  readonly zero: string;
  readonly start: (doc: unknown) => number;
}
/** What a tool says of where the places of its notes are counted from. */
export interface Counted {
  readonly zero: string;
  readonly across?: NotesAcross;
}
const fromLeft = ({ zero, across }: Counted): string =>
  across ? `${across.unit} from ${across.zero}` : `pixels from ${zero}`;
const place = (from: string): AgentParameter => ({
  type: 'number',
  description: `Where its top left corner is, in ${from}.`,
});
const size = (side: 'width' | 'height'): AgentParameter => ({
  type: 'integer',
  minimum: NOTE_SIZE.least[side],
  maximum: NOTE_SIZE.most,
  description: `Its ${side} in pixels.`,
});
/* what a note is given: its text, color, place and size */
const given = (counted: Counted): Record<string, AgentParameter> => ({
  text: TEXT,
  colour: COLOR,
  x: place(`${fromLeft(counted)}, to the right (less than 0 to the left)`),
  y: place(`pixels from ${counted.zero}, down (less than 0 up)`),
  width: size('width'),
  height: size('height'),
});

const noteText = (args: Args): string | undefined => {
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
const noteColor = (args: Args): string | undefined => {
  const value = args.colour;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (NOTE_COLORS as readonly string[]).includes(value)) {
    return value;
  }
  throw new Error(`colour is one of ${NOTE_COLORS.join(', ')}.`);
};
const noteSize = (args: Args, side: 'width' | 'height'): number | undefined => {
  const value = numberArg(args, side, true);
  if (value !== undefined && (value < NOTE_SIZE.least[side] || value > NOTE_SIZE.most)) {
    throw new Error(`${side} is from ${NOTE_SIZE.least[side]} to ${NOTE_SIZE.most} pixels.`);
  }
  return value;
};
/* what was given of a note, checked, without what was not */
const changeOf = (args: Args): NoteChange =>
  Object.fromEntries(
    Object.entries({
      text: noteText(args),
      colour: noteColor(args),
      x: numberArg(args, 'x', true),
      y: numberArg(args, 'y', true),
      width: noteSize(args, 'width'),
      height: noteSize(args, 'height'),
    }).filter(([, value]) => value !== undefined),
  );

/** What the agent does with notes, of documents that keep theirs in a way. */
export function noteFunctions<D>(notes: NotesIn<D>, counted: Counted): ReadonlyArray<AgentFunction<D>> {
  const named = (doc: D, args: Args): string => {
    const id = textArg(args, 'note');
    const ids = notes.of(doc).map(note => note.id);
    if (!ids.includes(id)) {
      throw new Error(
        ids.length ? `No note has the id "${id}". The notes are: ${ids.join(', ')}.` : 'There are no notes.',
      );
    }
    return id;
  };
  return [
    agentFunction<D>(
      'add_note',
      'Adds a free note to the diagram: a text in Markdown in a box of its own beside what the diagram shows, in a color. It belongs to no element. Without a place it goes over the diagram, beside the notes that are there.',
      given(counted),
      ['text'],
      (before, args) => {
        const doc = structuredClone(before);
        const { text = '', x, y, ...look } = changeOf(args);
        const held = notes.of(doc);
        const wide = look.width ?? NOTE_SIZE.fresh.width;
        const high = look.height ?? NOTE_SIZE.fresh.height;
        const free = counted.across
          ? { x: counted.across.start(doc), y: overNotes(held, high) }
          : placeOver(held, { width: wide, height: high });
        const made = withNoteAdded(held, { x: x ?? free.x, y: y ?? free.y }, { ...look, text, author: 'Agent' });
        const note = present(made.notes.at(-1), 'the note that was added');
        return {
          document: notes.with(doc, made.notes),
          said: `Added a ${note.colour} note (id ${note.id}) at ${note.x}, ${note.y}, ${note.width} × ${note.height}.`,
          label: 'Add a note',
        };
      },
    ),
    agentFunction<D>(
      'change_note',
      'Changes a free note of the diagram: its text, its color, where it is or how large. What is not given stays as it is.',
      { note: NOTE, ...given(counted) },
      ['note'],
      (before, args) => {
        const doc = structuredClone(before);
        const id = named(doc, args);
        const what = changeOf(args);
        const names = Object.keys(what);
        if (!names.length) {
          throw new Error('Say what to change: text, colour, x, y, width or height.');
        }
        return {
          document: notes.with(doc, withNoteChanged(notes.of(doc), id, what)),
          said: `Changed the note ${id}: ${names.join(', ')}.`,
          label: 'Change a note',
        };
      },
    ),
    agentFunction<D>(
      'remove_note',
      'Takes a free note of the diagram away.',
      { note: NOTE },
      ['note'],
      (before, args) => {
        const doc = structuredClone(before);
        const id = named(doc, args);
        return {
          document: notes.with(doc, withoutNotes(notes.of(doc), [id])),
          said: `Took the note ${id} away.`,
          label: 'Remove a note',
        };
      },
    ),
  ];
}

/** What it is told of each of those functions, by what a person calls the document. */
export const notesMeta = (called: string): Readonly<Record<string, AgentFunctionMeta>> => ({
  add_note: {
    title: `Add a note to a ${called}`,
    effect: { does: 'adds' },
    when: 'Use it for a remark beside the diagram that is part of none of its elements.',
    examples: [{ text: 'Ask the team about the **budget**', colour: 'blue', x: 200, y: -200 }],
  },
  change_note: {
    title: `Change a note of a ${called}`,
    effect: { does: 'changes' },
    examples: [{ note: 'abc123', text: '- [x] Budget agreed' }],
  },
  remove_note: { title: `Remove a note of a ${called}`, effect: { does: 'removes' } },
});

/** The notes in words, where there are any: add_note tells how the first one is added. */
export function notesDescribed<D>(notes: NotesIn<D>, counted: Counted, doc: D): string {
  const held = notes.of(doc);
  return held.length
    ? [
        '',
        `Free notes (${held.length}), each placed by its top left corner, x in ${fromLeft(counted)} to the right and y in pixels from ${counted.zero} down:`,
        ...held.map(
          note =>
            `- id ${note.id}, ${note.colour}, at ${note.x}, ${note.y}, ${note.width} × ${note.height}${note.author ? `, added by ${note.author}` : ''}: ${JSON.stringify(note.text)}`,
        ),
      ].join('\n')
    : '';
}

/** What a tool offers the agent, with the notes of its documents: called is what a person calls the document, and zero
    where the places of the notes are counted from. */
export const agentWithNotes = <D>(
  agent: AgentForm<D>,
  notes: NotesIn<D>,
  { called, ...counted }: Counted & { readonly called: string },
): AgentForm<D> => ({
  ...agent,
  describe: doc => agent.describe(doc) + notesDescribed(notes, counted, doc),
  functions: [...agent.functions, ...withMeta(noteFunctions(notes, counted), notesMeta(called))],
});
