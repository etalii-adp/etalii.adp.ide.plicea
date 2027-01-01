/* The notes of a diagram whose page keeps its document itself, in no document area (noted-editor.ts), as one that is
   read of a source and kept beside it: what the parts of the page know of them, what the Properties show of the one
   that is selected, and what the Toolbox offers. */
import { useRef } from 'preact/hooks';
import {
  type Change,
  type HeldNotes,
  type Item,
  type Named,
  NOTE_OFFER,
  NOWHERE,
  type NotesKept,
  type NotesPlane,
  type PropSheet,
  type ToolHost,
  noteAt,
  noteSheet,
  useHolding,
} from '../../../../../../core/client/portal/tool/kit';
import type { NotesIn } from '../../../../../../core/platform/notes/notes';

/** How such a page changes its document: by is given a copy, and pick says what is selected afterwards. */
export type OwnChange<T> = (by: (doc: T) => void, pick?: string | (() => string | undefined)) => Promise<void>;
/* nothing moves in a document its page keeps itself: an element is called what it was called */
const SAME: Named = { one: element => element, all: elements => [...elements], at: element => element };

/** What such a page says of its document and of what is selected on it. */
export interface OwnNotesGiven<T extends object> {
  readonly item: Item;
  readonly host: ToolHost;
  readonly doc: T | undefined;
  /* how the document keeps its notes, where the one that is given is changed (change), and what the surface its plane is on is of */
  readonly notes: NotesIn<T>;
  readonly surface: string;
  /* what the canvas calls the element that is selected, a note as noteMark says */
  readonly selected: string | undefined;
  readonly pick: (element: string) => void;
  readonly change: OwnChange<T>;
  readonly locked: string | null;
}
/** The notes of such a page. */
export interface OwnNotes {
  readonly held: HeldNotes;
  /* what the Properties show of an element that is a note */
  readonly sheet: (element: string) => PropSheet | null;
  /* says to the Toolbox that a note can be added */
  readonly offer: () => void;
}

/** The notes of the document such a page shows. */
export function useOwnNotes<T extends object>(given: OwnNotesGiven<T>): OwnNotes {
  const { item, host, doc, notes, surface, selected, pick, locked } = given;
  const change: Change<T> = (by, picks) =>
    given.change(now => {
      by(now, SAME);
    }, picks);
  const plane = useRef<NotesPlane>(NOWHERE);
  const kept: NotesKept = {
    of: now => (now ? notes.of(now as T) : []),
    set: (now, next) => void notes.with(now as T, next),
  };
  const held = useHolding({
    kept,
    surface,
    item,
    host,
    doc,
    selected: selected === undefined ? [] : [selected],
    pick,
    change,
    locked: locked !== null,
    plane: () => plane.current,
    laid: on => {
      plane.current = on;
    },
  });
  return {
    held,
    sheet: element => {
      const note = noteAt(kept, doc, element);
      return (
        (note &&
          noteSheet(kept, note, { host, item, named: () => undefined, change, locked: locked !== null }, false)) ??
        null
      );
    },
    offer: () => {
      host.toolbox.offers(item, 'the canvas', [NOTE_OFFER], (_entry, at) => held.add(at), locked ?? '');
    },
  };
}
