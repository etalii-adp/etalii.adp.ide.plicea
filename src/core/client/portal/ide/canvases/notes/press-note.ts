/* What the notes on a level do: moving, sizing, editing and choosing them. */
import {
  FRESH,
  LARGEST,
  type NoteActions,
  type NoteView,
  SHOWN,
  SMALLEST,
  type Stage,
  clicks,
  freePlace,
  lockOf,
  noteFor,
} from './free-place';
import type { Item, Note, NoteBox, NoteChange, Point, PropSheet } from '../../types';
import { byId, fromLink, lockedWhy, unwritable } from '../../model';
import { inTurn, openedProject, refused } from '../../storage';
import { read, tick } from '../../../tool/kit/writing/markdown';
import { capital, inFull, whenOf } from '../../../../../storage/text';
import { settle, state } from '../../state';
import { editSeveral } from '../../tools/tool-parts';
import { $maybe, clamp, hit } from '../../../dom';
import type { Typed } from '../../../tool/kit/writing/note-text';
import { formatted, keyOnNote, putTyped, typedIn } from '../../../tool/kit/writing/note';
import { toast } from '../../../dialogs/popups';
import { present } from '../../../../../platform/present';
import { pressed } from '../../../keys';
import { KEYS } from '../../../keys/default-keys';
import { follow, still } from '../../../drag';
import { layoutOf } from '../card-places';

let stage: Stage | null = null;

/* the selected note, by its id; the note that is typed in with its text as far as it was typed; the note that is being
   moved or resized, with where it is and how large while it is */
let selected: string | null = null;

let editing: { id: string; draft: string; from: string } | null = null;

let moving: { id: string; box: NoteBox } | null = null;

/* what the Properties show of the selected note: while they show something else, no note is selected */
let sheet: PropSheet | null = null;

const noteOf = (id: string | null): Note | undefined =>
  id ? stage?.level.notes?.find(note => note.id === id) : undefined;

/* the item a note shows in the place of its card, where it is one of an item that is still on the level */
const itemOf = (note: Note | undefined, level: Item | undefined = stage?.level): Item | undefined => {
  const item = note?.of ? byId(note.of) : undefined;
  return item && item.parent === level ? item : undefined;
};

/* the text of a note: its own, or the text of the file of the item it shows; undefined while that is on its way */
const textOf = (note: Note): string | undefined => {
  if (!note.of) {
    return note.text;
  }
  const item = itemOf(note);
  return item ? openedProject().content.text(item) : '';
};

/* why a note of an item cannot be typed in, where its file is not written */
const fileLocked = (note: Note): string | null => {
  const item = itemOf(note);
  return item ? (lockedWhy(item) ?? unwritable(item)) : null;
};

/* the sheet of a note, for the Properties */
function sheetOf(note: Note, level: Item): PropSheet {
  const item = itemOf(note, level);
  const words = (item ? openedProject().content.text(item) : note.text) ?? '';
  const lines = read(words);
  const boxes = lines.filter(line => line.kind === 'check');
  const done = boxes.filter(box => box.checked).length;
  const from = lockOf(level);
  return {
    icon: 'note',
    colour: note.colour,
    title: item ? item.name : 'Note',
    subtitle: item ? `Shown as a note on ${level.name}` : 'On ' + level.name,
    groups: [
      [
        'Note',
        [
          [item ? 'Shown so by' : 'Added by', note.author],
          [item ? 'Shown so' : 'Added', inFull(note.addedAt)],
          ['Colour', capital(note.colour)],
          ['On canvas', level.name],
        ],
      ],
      [
        'Text',
        [
          ['Lines', String(words.trim() ? words.trim().split('\n').length : 0)],
          ['Checkboxes', boxes.length ? `${done} of ${boxes.length} ticked` : 'None'],
          ['Stored as', item ? 'Markdown, in its own file' : 'Markdown, in .adp'],
          ...(item ? ([['Colour and layout', 'In .adp']] as Array<[string, string]>) : []),
        ],
      ],
      [
        'Layout',
        [
          ['Position', `${Math.round(note.x)}, ${Math.round(note.y)}`],
          ['Size', `${Math.round(note.width)} × ${Math.round(note.height)}`],
        ],
      ],
      !!from?.link && ['Access', [['Read-only', `From ${fromLink(from)}`]]],
    ],
  };
}

/* Shows the selection as it is now: the Properties get the sheet of the selected note, or what they show without one,
   and the canvas is drawn again. The Properties are not brought up: the Toolbox may be what shows in their dock. */
function show(): void {
  const note = noteOf(selected);
  const level = stage?.level;
  if (note && level) {
    state.inspected = sheet = sheetOf(note, level);
  } else {
    if (sheet && state.inspected === sheet) {
      state.inspected = null;
    }
    sheet = null;
    selected = null;
  }
  stage?.paint();
}

/* after a note changed: the level is modified, which the Explorer, the Commit tool window and the bars show as the
   stores they read tell them */
function changed(): void {
  show();
}

const change = (id: string, what: NoteChange): Promise<void> => {
  const level = stage?.level;
  return level
    ? openedProject()
        .levels.changeNote(level, id, what)
        .then(changed, (error: unknown) => {
          refused(error);
          stage?.paint();
        })
    : Promise.resolve();
};

/* hands over what was typed in a note, when it differs from what the note has */
function commit(): void {
  const current = editing;
  const note = noteOf(current?.id ?? null);
  if (!current) {
    return;
  }
  editing = null;
  const item = itemOf(note);
  /* the text of a note of an item is its file, changed as the document's own tool changes it: one command, merged with
     what changed the file meanwhile, and shared where the document is */
  if (item) {
    if (current.from !== current.draft) {
      void editSeveral(() => [{ item, doc: current.draft, from: current.from }], `Edit ${item.name}`).then(changed);
    } else {
      stage?.paint();
    }
    return;
  }
  if (note && note.text !== current.draft) {
    void change(current.id, { text: current.draft });
  } else {
    stage?.paint();
  }
}

/* The canvas of a level shows from here on. On another level than before, nothing is selected or typed in. */
export function showNotes(on: Stage): void {
  if (stage && stage.level.id !== on.level.id) {
    leaveNotes(null);
  }
  stage = on;
}

/* The document area shows something else from here on, or with next the canvas of that level: what was typed is handed
   over, and no note is selected. */
export function leaveNotes(next: Item | null): void {
  if (!stage || stage.level.id === next?.id) {
    return;
  }
  commit();
  if (sheet && state.inspected === sheet) {
    state.inspected = null;
  }
  stage = null;
  selected = null;
  editing = null;
  moving = null;
  sheet = null;
}

/* true while a note is selected: the canvas marks no card then */
export const noteSelected = (): boolean => !!selected && state.inspected === sheet && !!noteOf(selected);

/* the notes of the canvas as it draws them now */
export function noteViews(): NoteView[] {
  const level = stage?.level;
  if (!level) {
    return [];
  }
  /* the Properties went on to something else, or the note is gone */
  if (selected && (state.inspected !== sheet || !noteOf(selected))) {
    selected = null;
    sheet = null;
    clicks.forget();
  }
  if (editing && !noteOf(editing.id)) {
    editing = null;
  }
  const locked = !!lockOf(level);
  const now = new Date();
  const shown = new Set<string>();
  return (level.notes ?? []).flatMap(note => {
    const item = itemOf(note, level);
    /* a note of an item that left the level shows nothing, and a second note of one item neither */
    if (note.of && (!item || shown.has(item.id))) {
      return [];
    }
    if (item) {
      shown.add(item.id);
    }
    const typed = editing?.id === note.id ? editing.draft : null;
    const box = moving?.id === note.id ? moving.box : { x: note.x, y: note.y, width: note.width, height: note.height };
    const text = textOf(note);
    return [
      {
        note,
        box,
        selected: selected === note.id,
        editing: typed !== null,
        draft: typed ?? '',
        text: text ?? '',
        coming: text === undefined,
        lines: read(text ?? ''),
        when: whenOf(note.addedAt, now),
        whenInFull: inFull(note.addedAt),
        locked,
        ...(item ? { item, place: (level.children ?? []).indexOf(item), fileLocked: !!fileLocked(note) } : {}),
      },
    ];
  });
}

const fieldOf = (id: string): HTMLTextAreaElement | null => {
  const surface = stage?.surface();
  return surface ? $maybe<HTMLTextAreaElement>(`.note[data-note="${id}"] textarea`, surface) : null;
};

/* selects a note, or none */
export function selectNote(id: string | null): void {
  if (editing && editing.id !== id) {
    commit();
  }
  selected = id;
  /* a click after the selection went elsewhere is a first click again */
  if (!id) {
    clicks.forget();
  }
  show();
}

/* starts typing in a note: its text shows as Markdown, with the caret at its end */
function edit(id: string): void {
  const note = noteOf(id);
  const level = stage?.level;
  if (!note || !level || lockOf(level)) {
    return;
  }
  /* a file that is not written is not typed in: the note says so by its Edit button, which is off */
  if (fileLocked(note)) {
    return;
  }
  const text = textOf(note);
  /* the file of an item is typed in once it is here */
  if (text === undefined) {
    return;
  }
  if (editing?.id !== id) {
    commit();
    editing = { id, draft: text, from: text };
  }
  selected = id;
  show();
  const field = fieldOf(id);
  if (!field) {
    return;
  }
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

/* puts a text with its selection in the field, as what was typed there */
function put(id: string, field: HTMLTextAreaElement, to: Typed | null): void {
  if (!to || editing?.id !== id) {
    return;
  }
  putTyped(field, to);
  editing.draft = to.text;
}

/* deletes a note; Undo puts it back while that is still what was done last */
function remove(id: string): void {
  const level = stage?.level;
  if (!level || lockOf(level)) {
    return;
  }
  const item = itemOf(noteOf(id));
  if (item) {
    void showAsCard(item);
    return;
  }
  if (editing?.id === id) {
    editing = null;
  }
  openedProject()
    .levels.removeNote(level, id)
    .then(done => {
      changed();
      stage?.surface()?.focus();
      toast(done.message, 'Undo', () => {
        inTurn(() => openedProject().history.undo(done.undo)).then(settle, refused);
      });
    }, refused);
}

/* what a note asks for */
export const noteActions: NoteActions = {
  edit,
  remove,
  colour: (id, colour) => {
    if (noteOf(id)?.colour !== colour) {
      void change(id, { colour });
    }
  },
  tick: (id, box, checked) => {
    const note = noteOf(id);
    const item = itemOf(note);
    const text = note && textOf(note);
    if (item && text !== undefined && !fileLocked(present(note, 'note'))) {
      void editSeveral(() => [{ item, doc: tick(text, box, checked), from: text }], `Edit ${item.name}`).then(changed);
      return;
    }
    if (note && !note.of) {
      void change(id, { text: tick(note.text, box, checked) });
    }
  },
  input: (id, text) => {
    if (editing?.id === id) {
      editing.draft = text;
    }
  },
  key: (id, event, field) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      stage?.surface()?.focus();
      return;
    }
    const to = keyOnNote(event, typedIn(field));
    if (to) {
      event.preventDefault();
      put(id, field, to);
    }
  },
  format: (id, what, field) => {
    put(id, field, formatted(what, typedIn(field)));
  },
  done: id => {
    if (editing?.id === id) {
      commit();
    }
  },
};

/* What a key does on the canvas while a note is selected: Delete takes it away, Enter and F2 start typing in it, Escape
   selects nothing. False for a key that is not for a note. */
export function noteKey(event: KeyboardEvent): boolean {
  if (!noteSelected() || !selected || editing) {
    return false;
  }
  /* Delete takes a note of an item away no more than it takes the item away: the item shows as a card from its menu */
  if (pressed(event, KEYS.remove)) {
    if (noteOf(selected)?.of) {
      return false;
    }
    remove(selected);
  } else if (pressed(event, KEYS.open) || pressed(event, KEYS.rename)) {
    edit(selected);
  } else if (event.key === 'Escape') {
    selectNote(null);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

/* What the pointer does on a note: a click selects it, a second click within a moment starts typing in it, dragging
   moves it, and dragging its corner resizes it. The canvas holds the pointer meanwhile, as it does for a card. */
export function pressNote(event: PointerEvent, at: HTMLElement, surface: HTMLElement): void {
  const on = stage;
  const id = at.dataset.note ?? '';
  const note = noteOf(id);
  if (!on || !note) {
    return;
  }
  const locked = !!lockOf(on.level);
  const resizes = !locked && !!hit(event, '[data-resize]');
  const from: NoteBox = { x: note.x, y: note.y, width: note.width, height: note.height };
  let moved = false;
  const move = (byX: number, byY: number): boolean => {
    if (stage !== on) {
      return false;
    }
    if (locked || editing?.id === id || (!moved && still(byX, byY))) {
      return true;
    }
    const scale = on.view().k;
    const dx = byX / scale;
    const dy = byY / scale;
    if (!moved) {
      moved = true;
      if (editing) {
        commit();
      }
      selected = id;
      state.inspected = sheet = sheetOf(note, on.level);
    }
    moving = {
      id,
      box: resizes
        ? {
            ...from,
            width: clamp(from.width + dx, SMALLEST.width, LARGEST),
            height: clamp(from.height + dy, SMALLEST.height, LARGEST),
          }
        : { ...from, x: Math.round(from.x + dx), y: Math.round(from.y + dy) },
    };
    on.paint();
    return true;
  };
  const up = (): void => {
    if (stage !== on) {
      moving = null;
      return;
    }
    const held = moving;
    if (moved && held) {
      /* the note stays where it was let go until the storage has it there */
      void change(id, { box: held.box }).then(() => {
        if (moving === held) {
          moving = null;
          stage?.paint();
        }
      });
      return;
    }
    if (clicks.second(id, !locked)) {
      edit(id);
    } else if (editing?.id !== id) {
      selectNote(id);
    }
  };
  follow(event, surface, { move, up });
}

/* starts typing in a note that was just added, once the level that shows holds it: the answer to adding it can come
   before the level is read again with it, as it does where reading the level takes a while */
function editWhenShown(id: string, until = performance.now() + 3000): void {
  if (noteOf(id)) {
    edit(id);
  } else if (performance.now() < until && selected === id) {
    requestAnimationFrame(() => {
      editWhenShown(id, until);
    });
  }
}

/* Puts a new note on the canvas that shows and starts typing in it: with its middle at a point of the page, or without
   one at a free place of what shows of the canvas. */
export async function addNote(at?: Point): Promise<void> {
  const on = stage;
  const surface = on?.surface();
  if (!on || !surface) {
    return;
  }
  const rect = surface.getBoundingClientRect();
  const view = on.view();
  const point = at
    ? {
        x: (at.x - rect.left - view.x) / view.k - FRESH.width / 2,
        y: (at.y - rect.top - view.y) / view.k - FRESH.height / 2,
      }
    : freePlace(on, surface);
  try {
    const made = await openedProject().levels.addNote(on.level, {
      x: Math.round(point.x),
      y: Math.round(point.y),
      ...FRESH,
    });
    if (stage?.level.id !== on.level.id) {
      return;
    }
    selected = made.note.id;
    changed();
    editWhenShown(made.note.id);
  } catch (error) {
    refused(error);
  }
}

/* Shows an item of a level as a note in the place of its card, where its card is; the note is selected where the
   canvas of the level shows. */
export async function showAsNote(item: Item): Promise<void> {
  const level = item.parent;
  if (!level || noteFor(level, item)) {
    return;
  }
  const at = layoutOf(level)[(level.children ?? []).indexOf(item)] ?? { x: 0, y: 0 };
  try {
    const made = await openedProject().levels.addNote(
      level,
      { x: Math.round(at.x), y: Math.round(at.y), ...SHOWN },
      '',
      '',
      '',
      item.id,
    );
    if (stage?.level.id !== level.id) {
      return;
    }
    selected = made.note.id;
    changed();
  } catch (error) {
    refused(error);
  }
}

/* Shows an item that shows as a note as its card again, where the note was. */
export async function showAsCard(item: Item): Promise<void> {
  const level = item.parent;
  const note = level && noteFor(level, item);
  if (!level || !note) {
    return;
  }
  if (editing?.id === note.id) {
    commit();
  }
  try {
    await openedProject().levels.removeNote(level, note.id);
    if (selected === note.id) {
      selected = null;
    }
    changed();
  } catch (error) {
    refused(error);
  }
}
