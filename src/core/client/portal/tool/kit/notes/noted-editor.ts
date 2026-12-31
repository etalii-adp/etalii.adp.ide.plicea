/* What makes a tool that shows a document one that shows notes on it too (editor.ts, notes): the same for every tool,
   which hands in how its documents keep them and draws the layer the notes are on (notes.tsx). The Toolbox offers a
   note, the Properties show the ones that are selected, Select All takes them in and Delete takes them away, beside
   the elements of the tool and as one step of Undo with them. The tool itself is never told of a note: what is
   selected reaches it without its notes. */
import { type VNode, h } from 'preact';
import type { Adding, Followed } from '../../../../contract/contract';
import type { Sheets, Shown, ToolHost } from '../../../../contract/host-shell';
import type { DeepReadonly, Falsy, Item, PropGroup, PropSheet, ToolboxGroup } from '../../../../contract/types';
import { type NotesIn, noteMark, noteMarked, withoutNotes } from '../../../../../platform/notes/notes';
import { idsOf, pickedOf } from '../controls/select/held-select';
import { NOWHERE, NotesHere, type NotesKept, type NotesPlane } from './held-notes';
import { MEMBER_KEPT, addNote, isNote, noteAt, useHolding } from './hold-notes';
import { noteSheet, notesInCommon } from './note-sheet';

/* the part of what a tool hands the document area that its notes are added to */
interface NotedTool<T> {
  View: (shown: Shown<T>) => VNode;
  sheet: (doc: DeepReadonly<T>, element: string, sheets: Sheets<T>) => PropSheet | null;
  follow?: Followed<T>;
  offers?: readonly ToolboxGroup[] | ((item: Item) => readonly ToolboxGroup[]);
  add?: (doc: T, adding: Adding) => string;
  selection?: {
    takes?: (elements: readonly string[]) => boolean;
    all: (doc: DeepReadonly<T>, item: Item) => string[];
    remove: (doc: T, elements: readonly string[]) => void;
    several?: (
      doc: DeepReadonly<T>,
      elements: readonly string[],
      sheets: Sheets<T>,
    ) => ReadonlyArray<PropGroup | Falsy>;
  };
}

/** The entry of the Toolbox that adds a note, and the group it is in. */
export const NOTE_ENTRY = 'note';
export const NOTE_OFFER: ToolboxGroup = {
  title: 'Notes',
  entries: [{ id: NOTE_ENTRY, label: 'Note', icon: 'note', colour: 'yellow' }],
};
const idsOfNotes = (elements: readonly string[]): string[] => elements.flatMap(one => noteMarked(one) ?? []);
const others = (elements: readonly string[]): string[] => elements.filter(one => !isNote(one));

/** How the documents of a tool keep their notes, as its page reads and changes them: as their member notes, or in the
    text a document is, which the page holds as { text }. */
export function notesKept(notes: true | NotesIn<string>): NotesKept {
  if (notes === true) {
    return MEMBER_KEPT;
  }
  /* the notes of the text that was read last: the page asks for them each time it is drawn */
  let last: { text: string; notes: ReturnType<typeof notes.of> } | undefined;
  return {
    of: doc => {
      const text = (doc as { text: string } | null)?.text ?? '';
      if (last?.text !== text) {
        last = { text, notes: notes.of(text) };
      }
      return last.notes;
    },
    set: (doc, next) => {
      const box = doc as { text: string };
      box.text = notes.with(box.text, next);
    },
  };
}

/* what a page knew of an item when it was drawn last, which the Toolbox adds a note by */
interface Drawn {
  readonly host: ToolHost;
  plane: NotesPlane;
}

/** A tool that shows notes on its documents too; showing says whether an item shows in a way that has them. */
export function withNotes<T, Given extends NotedTool<T>>(
  tool: Given,
  notes: true | NotesIn<string>,
  showing: (item: Item) => boolean,
): Given {
  const kept = notesKept(notes);
  const drawn = new Map<string, Drawn>();
  const planeOf = (item: Item): NotesPlane => drawn.get(item.id)?.plane ?? NOWHERE;

  const View = (shown: Shown<T>): VNode => {
    const { item, host, doc, picked, pick, locked } = shown;
    drawn.set(item.id, { host, plane: planeOf(item) });
    const selected = idsOf(picked);
    const held = useHolding({
      kept,
      item,
      host,
      doc,
      selected,
      pick,
      change: shown.change,
      locked,
      plane: () => planeOf(item),
      laid: plane => {
        drawn.set(item.id, { host, plane });
      },
    });
    return h(NotesHere.Provider, {
      value: held,
      children: h(tool.View, { ...shown, picked: pickedOf(others(selected)) }),
    }) as VNode;
  };

  const { follow, offers, selection } = tool;
  return {
    ...tool,
    View,
    sheet: (doc, element, sheets) => {
      if (!isNote(element)) {
        return tool.sheet(doc, element, sheets);
      }
      const note = noteAt(kept, doc, element);
      return note ? noteSheet(kept, note, sheets, planeOf(sheets.item).wide) : null;
    },
    ...(follow
      ? {
          follow: (from, to) => {
            const { still, at } = follow(from, to);
            return { still, at: element => (isNote(element) ? element : at(element)) };
          },
        }
      : {}),
    offers: (item: Item) => [
      ...((typeof offers === 'function' ? offers(item) : offers) ?? []),
      ...(showing(item) ? [NOTE_OFFER] : []),
    ],
    add: (doc, adding) =>
      adding.entry === NOTE_ENTRY
        ? addNote(kept, doc, {
            plane: planeOf(adding.item),
            at: adding.at,
            author: drawn.get(adding.item.id)?.host.shell.me() ?? '',
          })
        : (tool.add?.(doc, { ...adding, picked: pickedOf(others(idsOf(adding.picked))) }) ?? ''),
    selection: {
      /* a tool that takes care of what is selected itself still does, unless notes are */
      ...(selection ? {} : { takes: (elements: readonly string[]) => elements.some(isNote) }),
      all: (doc, item) => [
        ...(selection?.all(doc, item) ?? []),
        ...(showing(item) ? kept.of(doc).map(note => noteMark(note.id)) : []),
      ],
      remove: (doc, elements) => {
        const rest = others(elements);
        if (rest.length) {
          selection?.remove(doc, rest);
        }
        const gone = idsOfNotes(elements);
        if (gone.length) {
          kept.set(doc, withoutNotes(kept.of(doc), gone));
        }
      },
      several: (doc, elements, sheets) => {
        const rest = others(elements);
        if (!rest.length) {
          return [
            notesInCommon(
              kept,
              elements.flatMap(element => noteAt(kept, doc, element) ?? []),
              sheets,
            ),
          ];
        }
        return rest.length === elements.length ? (selection?.several?.(doc, elements, sheets) ?? []) : [];
      },
    },
  } satisfies NotedTool<T> & Given;
}
