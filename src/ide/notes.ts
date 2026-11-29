/* The notes on the canvas that shows: which one is selected, which one is typed in, and what selecting, typing, moving,
   resizing, colouring and deleting do. A note is kept with its level, so every change here is a command of the levels
   store, which can be taken back. */
import { $maybe, clamp, hit } from '../common/dom';
import { toast } from '../common/popups';
import { read, tick } from './markdown';
import { linkOf } from './model';
import { enter, indent, list, wrap, type Typed } from './note-text';
import type { Format, NoteActions, NoteView } from './notes.tsx';
import { repaint, repaintEverything } from './repaint';
import { settle, state } from './state';
import { project, refused, storage } from './storage';
import type { Item, Note, NoteBox, NoteChange, Point, PropSheet, View } from './types';

/* The canvas the notes are on, as its module hands it over: its level, how far its plane is moved and zoomed, the
   element of the plane's surroundings, where its cards are and how large, and how it is drawn again. */
export interface Stage {
  readonly level: Item;
  view: () => View;
  surface: () => HTMLElement | null;
  cards: () => NoteBox[];
  paint: () => void;
}

/* how small and how large a note can be, and how large a new one is; the storage holds a note to the same */
const SMALLEST = { width: 120, height: 72 };
const LARGEST = 1200;
const FRESH = { width: 220, height: 150 };

let stage: Stage | null = null;
/* the selected note, by its id; the note that is typed in with its text as far as it was typed; the note that is being
   moved or resized, with where it is and how large while it is */
let selected: string | null = null;
let editing: { id: string; draft: string } | null = null;
let moving: { id: string; box: NoteBox } | null = null;
/* what the Properties show of the selected note: while they show something else, no note is selected */
let sheet: PropSheet | null = null;
/* the last note clicked and when, to tell a double click */
let last: { id: string | null; t: number } = { id: null, t: 0 };

const noteOf = (id: string | null): Note | undefined =>
  id ? stage?.level.notes?.find(note => note.id === id) : undefined;
/* the linked repository that makes the notes of a level read-only: one the level is, or is in */
const lockOf = (level: Item): Item | null => linkOf(level);
const capital = (text: string): string => (text ? text[0].toUpperCase() + text.slice(1) : text);

const two = (value: number): string => String(value).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* when a note was added, in a few words: the time of today and yesterday, the day of this year, and the year before
   that */
export function whenOf(at: Date, now = new Date()): string {
  const day = (date: Date): number =>
    Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 864e5 + 0.5);
  const ago = day(now) - day(at);
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  if (ago === 0) return 'Today ' + time;
  if (ago === 1) return 'Yesterday ' + time;
  return (
    `${at.getDate()} ${MONTHS[at.getMonth()]}` + (at.getFullYear() === now.getFullYear() ? '' : ' ' + at.getFullYear())
  );
}
const inFull = (at: Date): string =>
  `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${two(at.getHours())}:${two(at.getMinutes())}`;

/* the sheet of a note, for the Properties */
function sheetOf(note: Note, level: Item): PropSheet {
  const lines = read(note.text);
  const boxes = lines.filter(line => line.kind === 'check');
  const done = boxes.filter(box => box.kind === 'check' && box.checked).length;
  const from = lockOf(level);
  return {
    icon: 'note',
    colour: note.colour,
    title: 'Note',
    subtitle: 'On ' + level.name,
    groups: [
      [
        'Note',
        [
          ['Added by', note.author],
          ['Added', inFull(note.addedAt)],
          ['Colour', capital(note.colour)],
          ['On canvas', level.name],
        ],
      ],
      [
        'Text',
        [
          ['Lines', String(note.text.trim() ? note.text.trim().split('\n').length : 0)],
          ['Checkboxes', boxes.length ? `${done} of ${boxes.length} ticked` : 'None'],
          ['Stored as', 'Markdown, in .adp'],
        ],
      ],
      [
        'Layout',
        [
          ['Position', `${Math.round(note.x)}, ${Math.round(note.y)}`],
          ['Size', `${Math.round(note.width)} × ${Math.round(note.height)}`],
        ],
      ],
      !!from?.link && ['Access', [['Read-only', `From ${from.name} @ ${from.link.ref}`]]],
    ],
  };
}

/* Shows the selection as it is now: the Properties get the sheet of the selected note, or what they show without one,
   and the canvas is drawn again. The Properties are not brought up: the Toolbox may be what shows in their dock. */
function show(): void {
  const note = noteOf(selected);
  const level = stage?.level;
  if (note && level) state.inspected = sheet = sheetOf(note, level);
  else {
    if (sheet && state.inspected === sheet) state.inspected = null;
    sheet = null;
    selected = null;
  }
  stage?.paint();
  repaint('properties');
}
/* after a note changed: the level is modified, which the Explorer, the Commit tool window and the bars show */
function changed(): void {
  show();
  repaint('explorer', 'commit', 'status', 'title');
}
const change = (id: string, what: NoteChange): Promise<void> => {
  const level = stage?.level;
  return level
    ? project.levels.changeNote(level, id, what).then(changed, error => {
        refused(error);
        stage?.paint();
      })
    : Promise.resolve();
};

/* hands over what was typed in a note, when it differs from what the note has */
function commit(): void {
  const current = editing;
  const note = noteOf(current?.id ?? null);
  if (!current) return;
  editing = null;
  if (note && note.text !== current.draft) void change(current.id, { text: current.draft });
  else stage?.paint();
}

/* The canvas of a level shows from here on. On another level than before, nothing is selected or typed in. */
export function showNotes(on: Stage): void {
  if (stage && stage.level.id !== on.level.id) leaveNotes(null);
  stage = on;
}
/* The document area shows something else from here on, or with next the canvas of that level: what was typed is handed
   over, and no note is selected. */
export function leaveNotes(next: Item | null): void {
  if (!stage || stage.level.id === next?.id) return;
  commit();
  if (sheet && state.inspected === sheet) state.inspected = null;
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
  if (!level) return [];
  /* the Properties went on to something else, or the note is gone */
  if (selected && (state.inspected !== sheet || !noteOf(selected))) {
    selected = null;
    sheet = null;
    last = { id: null, t: 0 };
  }
  if (editing && !noteOf(editing.id)) editing = null;
  const locked = !!lockOf(level);
  const now = new Date();
  return (level.notes ?? []).map(note => {
    const typed = editing?.id === note.id ? editing.draft : null;
    const box = moving?.id === note.id ? moving.box : { x: note.x, y: note.y, width: note.width, height: note.height };
    return {
      note,
      box,
      selected: selected === note.id,
      editing: typed !== null,
      draft: typed ?? '',
      lines: read(note.text),
      when: whenOf(note.addedAt, now),
      whenInFull: inFull(note.addedAt),
      locked,
    };
  });
}
/* where the notes are and how large, for a canvas that fits everything it holds */
export const noteBoxes = (level: Item): NoteBox[] =>
  (level.notes ?? []).map(note => ({ x: note.x, y: note.y, width: note.width, height: note.height }));
/* the colours a note can have, by name; the first is the one a new note gets */
export const noteColours = (): readonly string[] => storage.catalogue.options('note-colours');

const fieldOf = (id: string): HTMLTextAreaElement | null => {
  const surface = stage?.surface();
  return surface ? $maybe<HTMLTextAreaElement>(`.note[data-note="${id}"] textarea`, surface) : null;
};
/* selects a note, or none */
export function selectNote(id: string | null): void {
  if (editing && editing.id !== id) commit();
  selected = id;
  /* a click after the selection went elsewhere is a first click again */
  if (!id) last = { id: null, t: 0 };
  show();
}
/* starts typing in a note: its text shows as Markdown, with the caret at its end */
function edit(id: string): void {
  const note = noteOf(id);
  const level = stage?.level;
  if (!note || !level || lockOf(level)) return;
  if (editing?.id !== id) {
    commit();
    editing = { id, draft: note.text };
  }
  selected = id;
  show();
  const field = fieldOf(id);
  if (!field) return;
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

/* puts a text with its selection in the field, as what was typed there */
function put(id: string, field: HTMLTextAreaElement, to: Typed | null): void {
  if (!to || editing?.id !== id) return;
  field.value = to.text;
  field.setSelectionRange(to.from, to.to);
  editing.draft = to.text;
  field.focus();
}
const typedIn = (field: HTMLTextAreaElement): Typed => ({
  text: field.value,
  from: field.selectionStart,
  to: field.selectionEnd,
});
/* what a button of the bar, or its key, does to the text */
function format(what: Format, typed: Typed): Typed {
  if (what === 'bold') return wrap(typed, '**');
  if (what === 'italic') return wrap(typed, '*');
  if (what === 'underline') return wrap(typed, '<u>', '</u>');
  if (what === 'bullet' || what === 'check') return list(typed, what);
  return indent(typed, what === 'in' ? 1 : -1);
}
const KEYS: Record<string, Format> = { b: 'bold', i: 'italic', u: 'underline' };

/* deletes a note; Undo puts it back while that is still what was done last */
function remove(id: string): void {
  const level = stage?.level;
  if (!level || lockOf(level)) return;
  if (editing?.id === id) editing = null;
  project.levels.removeNote(level, id).then(done => {
    changed();
    stage?.surface()?.focus();
    toast(done.message, 'Undo', () => {
      project.history.undo(done.undo).then(() => {
        settle();
        repaintEverything();
      }, refused);
    });
  }, refused);
}

/* what a note asks for */
export const noteActions: NoteActions = {
  edit,
  remove,
  colour: (id, colour) => {
    if (noteOf(id)?.colour !== colour) void change(id, { colour });
  },
  tick: (id, box, checked) => {
    const note = noteOf(id);
    if (note) void change(id, { text: tick(note.text, box, checked) });
  },
  input: (id, text) => {
    if (editing?.id === id) editing.draft = text;
  },
  key: (id, event, field) => {
    const main = (event.ctrlKey || event.metaKey) && !event.altKey;
    const key = event.key.toLowerCase();
    if (event.key === 'Escape') {
      event.preventDefault();
      stage?.surface()?.focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      put(id, field, indent(typedIn(field), event.shiftKey ? -1 : 1));
    } else if (event.key === 'Enter' && !event.shiftKey && !main) {
      const to = enter(typedIn(field));
      if (to) {
        event.preventDefault();
        put(id, field, to);
      }
    } else if (main && !event.shiftKey && KEYS[key]) {
      event.preventDefault();
      put(id, field, format(KEYS[key], typedIn(field)));
    }
  },
  format: (id, what, field) => put(id, field, format(what, typedIn(field))),
  done: id => {
    if (editing?.id === id) commit();
  },
};

/* What a key does on the canvas while a note is selected: Delete takes it away, Enter and F2 start typing in it, Escape
   selects nothing. False for a key that is not for a note. */
export function noteKey(event: KeyboardEvent): boolean {
  if (!noteSelected() || !selected || editing) return false;
  if (event.key === 'Delete' || event.key === 'Backspace') remove(selected);
  else if (event.key === 'Enter' || event.key === 'F2') edit(selected);
  else if (event.key === 'Escape') selectNote(null);
  else return false;
  event.preventDefault();
  return true;
}

/* What the pointer does on a note: a click selects it, a second click within a moment starts typing in it, dragging
   moves it, and dragging its corner resizes it. The canvas holds the pointer meanwhile, as it does for a card. */
export function pressNote(event: PointerEvent, at: HTMLElement, surface: HTMLElement): void {
  const on = stage;
  const id = at.dataset.note ?? '';
  const note = noteOf(id);
  if (!on || !note) return;
  const locked = !!lockOf(on.level);
  const resizes = !locked && !!hit(event, '[data-resize]');
  const startX = event.clientX;
  const startY = event.clientY;
  const from: NoteBox = { x: note.x, y: note.y, width: note.width, height: note.height };
  let moved = false;
  surface.setPointerCapture(event.pointerId);
  const move = (event: PointerEvent): void => {
    if (stage !== on) {
      surface.removeEventListener('pointermove', move);
      return;
    }
    if (locked || editing?.id === id || (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) < 4))
      return;
    const scale = on.view().k;
    const dx = (event.clientX - startX) / scale;
    const dy = (event.clientY - startY) / scale;
    if (!moved) {
      moved = true;
      if (editing) commit();
      selected = id;
      state.inspected = sheet = sheetOf(note, on.level);
      repaint('properties');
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
  };
  const up = (): void => {
    surface.removeEventListener('pointermove', move);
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
    const now = Date.now();
    if (!locked && last.id === id && now - last.t < 450) {
      last = { id: null, t: 0 };
      edit(id);
    } else {
      last = { id, t: now };
      if (editing?.id !== id) selectNote(id);
    }
  };
  surface.addEventListener('pointermove', move);
  surface.addEventListener('pointerup', up, { once: true });
}

/* A place for a new note on what shows of the canvas: the free place nearest to its middle, where the note touches no
   card and no other note. Without one, its middle, a step further for each note that is there already. */
function freePlace(on: Stage, surface: HTMLElement): Point {
  const rect = surface.getBoundingClientRect();
  const view = on.view();
  const gap = 14;
  const edge = 16 / view.k;
  const grid = 30;
  const left = -view.x / view.k + edge;
  const top = -view.y / view.k + edge;
  const right = (rect.width - view.x) / view.k - edge - FRESH.width;
  const bottom = (rect.height - view.y) / view.k - edge - FRESH.height;
  const middleX = (left + right) / 2;
  const middleY = (top + bottom) / 2;
  const taken = [...on.cards(), ...noteBoxes(on.level)];
  const free = (x: number, y: number): boolean =>
    !taken.some(
      other =>
        x < other.x + other.width + gap &&
        other.x < x + FRESH.width + gap &&
        y < other.y + other.height + gap &&
        other.y < y + FRESH.height + gap,
    );
  let best: Point | null = null;
  let near = Infinity;
  for (let x = left; x <= right; x += grid)
    for (let y = top; y <= bottom; y += grid) {
      const far = Math.hypot(x - middleX, y - middleY);
      if (far < near && free(x, y)) {
        best = { x, y };
        near = far;
      }
    }
  const step = ((on.level.notes?.length ?? 0) % 6) * 24;
  return best ?? { x: middleX + step, y: middleY + step };
}

/* Puts a new note on the canvas that shows and starts typing in it: with its middle at a point of the page, or without
   one at a free place of what shows of the canvas. */
export async function addNote(at?: Point): Promise<void> {
  const on = stage;
  const surface = on?.surface();
  if (!on || !surface) return;
  const rect = surface.getBoundingClientRect();
  const view = on.view();
  const point = at
    ? {
        x: (at.x - rect.left - view.x) / view.k - FRESH.width / 2,
        y: (at.y - rect.top - view.y) / view.k - FRESH.height / 2,
      }
    : freePlace(on, surface);
  try {
    const made = await project.levels.addNote(on.level, { x: Math.round(point.x), y: Math.round(point.y), ...FRESH });
    if (stage?.level.id !== on.level.id) return;
    selected = made.note.id;
    changed();
    edit(made.note.id);
  } catch (error) {
    refused(error);
  }
}
