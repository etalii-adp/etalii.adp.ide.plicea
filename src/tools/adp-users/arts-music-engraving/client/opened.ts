/* The Music Engraving Designer (etalii.adp spec 120): the score is the text of its file, read with the files it
   includes, and shown as the pages of sheet music its engraver lays out (opened.tsx). Which book shows, how its pages
   show, the zoom and the page in sight are kept as the page keeps the look of a document. A new score starts as the
   starter says (disk/starter.ts). */
import { h, type VNode } from 'preact';
import { pickedOf, toolBy, type Shown, type Tool } from '../../../../core/client/common/tool/kit';
import { starter } from '../disk/starter';
import { signSheet } from './properties';
import { edit } from './operations';
import { scoreOf, signOf, selectedFroms } from './shared';
import { toolboxGroups } from './toolbox.tsx';
import { entryEdit } from './toolbox';
import { engraving, type Engraving, UNIT } from '../../library-vexflow/client/public';
import type { Engraved, EngravedPage } from './engrave/engrave';

/* where a person was in a score, kept as the page keeps the look of a document */
const LOOK = (id: string): string => `music-engraving-look-${id}`;

const lookOf = (kept: unknown): Look =>
  kept && typeof kept === 'object' ? { ...NO_LOOK, ...(kept as Partial<Look>) } : NO_LOOK;

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  MusicPages,
}: {
  MusicPages: (props: Shown<{ text: string }> & { look: Look; keep: (look: Look) => void }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<{ text: string }>({
      text: true,
      View: (shown: Shown<{ text: string }>): VNode =>
        h(MusicPages, {
          ...shown,
          look: lookOf(host.shell.looked(LOOK(shown.item.id))),
          keep: (look: Look) => {
            host.shell.look(LOOK(shown.item.id), look);
            host.shell.redraw();
          },
        }) as VNode,
      empty: () => ({ text: starter() }),
      onto: 'the score',
      /* notes, rests and marks, on the note they are dropped on or on what is selected (toolbox.tsx) */
      offers: toolboxGroups(),
      add: (box, adding) => {
        const under = adding.dropped ? signAt(adding.dropped.x, adding.dropped.y) : undefined;
        const read = scoreOf(host, adding.item, box.text);
        const edited = read.waiting
          ? { refused: 'the files the score includes are still being read.' }
          : entryEdit(read.texts, adding, under);
        if (edited.refused !== undefined) {
          host.problems.failed(adding.item, `Adding was not made: ${edited.refused}`);
          return adding.picked;
        }
        /* what changes the score's own text alone is the Toolbox's one change of it; what changes an included file too
         is saved with it as one command */
        if (edited.changed.length === 1 && edited.changed[0] === '') box.text = edited.texts.get('')!;
        else if (edited.changed.length) void edit(host, adding.item, box.text, 'Add', () => edited);
        return edited.picked?.length ? pickedOf(edited.picked.map(signOf)) : adding.picked;
      },
      /* what the Properties say of the note, chord or rest that is marked */
      sheet: (doc, element, sheets) => signSheet(doc, element, sheets),
    }),
  );

/* how the pages show: one at a time, two side by side, or all one under the other */
export type PageMode = 'one' | 'side' | 'continuous';

export const MODES: readonly (readonly [PageMode, string, string])[] = [
  ['one', 'One page', 'doc'],
  ['side', 'Two pages side by side', 'canvas'],
  ['continuous', 'All pages one under the other', 'list'],
];

/* where a person was in a score, kept as the page keeps the look of a document: the book, how the pages show, the
   zoom (null for fitted) and the page in sight */
export interface Look {
  readonly book: number;
  readonly mode: PageMode;
  readonly zoom: number | null;
  readonly page: number;
}

export const NO_LOOK: Look = { book: 0, mode: 'continuous', zoom: null, page: 0 };

/* the room around a page and between pages, in pixels */
export const GAP = 16;

/* how far it zooms in and out, as a factor of the size the page has on paper */
export const LEAST = 0.2;

export const MOST = 4;

export const STEP = 1.2;

/* the button a context menu comes from, which also moves the pages where it is the button that moves a canvas */
export const CONTEXT_BUTTON = 2;

/* the pixels of a millimetre on a screen of 96 pixels to the inch: what 100% is */
export const PIXELS_PER_MM = 96 / 25.4;

/* VexFlow and Bravura, loaded the first time a score is shown */
export let loaded: Engraving | undefined;

/* loads them, and keeps them for the next score */
export const loadEngraving = (): Promise<Engraving> => engraving().then(done => (loaded = done));

/* how many pages stand side by side */
export const across = (mode: PageMode): number => (mode === 'side' ? 2 : 1);

/* the zoom as a factor of the page's size on paper: the one kept, else the one that fits the room */
export function zoomOf(look: Look, engraved: Engraved, room: { width: number; height: number }): number {
  if (look.zoom !== null) return look.zoom;
  const { sheet } = engraved;
  const paper = (spaces: number): number => (spaces / sheet.perMillimetre) * PIXELS_PER_MM;
  const columns = across(look.mode);
  const wide = (room.width - GAP * (columns + 1)) / (columns * paper(sheet.width));
  const high = (room.height - GAP * 2) / paper(sheet.height);
  const fitted = look.mode === 'continuous' ? wide : Math.min(wide, high);
  return Math.max(LEAST, Math.min(MOST, fitted));
}

export const zoomed = (look: Look, engraved: Engraved, room: { width: number; height: number }, by: number): number =>
  Math.max(LEAST, Math.min(MOST, zoomOf(look, engraved, room) * by));

/* the systems drawn into a page, by what they show: a system that shows the same after an edit is kept as it was
   drawn and only moved, so that an edit draws again only the systems it changed */
const drawnSystems = new WeakMap<HTMLDivElement, Map<string, HTMLDivElement>>();

const signatures = new WeakMap<object, string>();

/* what a system shows, with the ids of its signs numbered from its own first one: the ids count on through a whole
   engraving, so a system after an edit has others even where it shows the same */
const signatureOf = (sign: object): string => {
  let known = signatures.get(sign);
  if (known === undefined) {
    const ids = new Map<string, string>();
    known = JSON.stringify(sign, (_, value: unknown) => {
      if (typeof value !== 'string' || !/^s\d+$/.test(value)) return value;
      let id = ids.get(value);
      if (id === undefined) ids.set(value, (id = `s${ids.size}`));
      return id;
    });
    signatures.set(sign, known);
  }
  return known;
};

/* draws a page's titles and systems into its element, in VexFlow's units: the page is zoomed as a whole */
export function drawPage(target: HTMLDivElement, page: EngravedPage, engraved: Engraved, engraver: Engraving): void {
  const before = drawnSystems.get(target) ?? new Map<string, HTMLDivElement>();
  const after = new Map<string, HTMLDivElement>();
  const children: HTMLElement[] = [];
  for (const title of page.titles) {
    const line = document.createElement('div');
    line.className = 'me-heading';
    line.textContent = title.text;
    const shift = title.align === 'center' ? '-50%' : title.align === 'right' ? '-100%' : '0';
    line.style.cssText =
      `left:${title.x * UNIT}px;top:${(title.y - title.size) * UNIT}px;font-size:${title.size * UNIT}px;` +
      `transform:translateX(${shift});${title.italic ? 'font-style:italic;' : ''}`;
    children.push(line);
  }
  for (const system of page.systems) {
    const signature = signatureOf(system.sign);
    const kept = before.get(signature);
    if (kept && !after.has(signature)) {
      before.delete(signature);
      after.set(signature, kept);
      const top = Number(kept.dataset.top ?? 0);
      kept.style.left = `${system.x * UNIT}px`;
      kept.style.top = `${(system.y - top) * UNIT}px`;
      children.push(kept);
      continue;
    }
    const place = document.createElement('div');
    place.className = 'me-system';
    /* VexFlow measures what it draws, so the system is drawn where it is in the document */
    target.append(place);
    try {
      const drawn = engraver.draw(place, system.sign);
      drawn.element.setAttribute('viewBox', `0 0 ${system.sign.width * UNIT} ${drawn.height * UNIT}`);
      drawn.element.setAttribute('width', String(system.sign.width * UNIT));
      drawn.element.setAttribute('height', String(drawn.height * UNIT));
      place.dataset.top = String(drawn.top);
      place.style.cssText = `left:${system.x * UNIT}px;top:${(system.y - drawn.top) * UNIT}px`;
      if (!after.has(signature)) after.set(signature, place);
    } catch (error) {
      place.className = 'me-system me-unsaid';
      place.textContent = `Bars ${system.firstBar} to ${system.lastBar} could not be drawn: ${String(error)}`;
      place.style.cssText = `left:${system.x * UNIT}px;top:${system.y * UNIT}px;font-size:${2 * UNIT}px`;
    }
    children.push(place);
  }
  /* the number of every page after the first, at its top, outside the margin */
  if (page.number > 1) {
    const number = document.createElement('div');
    number.className = 'me-number';
    number.textContent = String(page.number);
    const { sheet } = engraved;
    number.style.cssText = `right:${sheet.right * UNIT}px;top:${(sheet.top / 2) * UNIT}px;font-size:${2 * UNIT}px`;
    children.push(number);
  }
  target.replaceChildren(...children);
  drawnSystems.set(target, after);
}

/* the note, chord or rest under a point of the page, never the staff it is on: where the boxes of several are there, as
   a long rest's is over the notes of other voices, the smallest */
export function signAt(x: number, y: number): string | undefined {
  /* VexFlow lets few of its shapes take the pointer, so the signs are found by where they are drawn */
  const sheet = document.elementsFromPoint(x, y).find(element => element.classList.contains('me-sheet'));
  let best: { from: string; area: number } | undefined;
  for (const sign of sheet?.querySelectorAll('[data-from]:not([data-sign^="staff-"])') ?? []) {
    const box = sign.getBoundingClientRect();
    if (x < box.left - 2 || x > box.right + 2 || y < box.top - 2 || y > box.bottom + 2) continue;
    const area = box.width * box.height;
    if (!best || area < best.area) best = { from: sign.getAttribute('data-from')!, area };
  }
  return best?.from;
}

/* marks the notes and chords that sound now, wherever they are drawn */
export const markSounding = (within: Element, heard: ReadonlySet<string>): void => markAs(within, 'me-sounding', heard);

/* the page each note, chord and rest of an engraving is drawn on, by where it is written */
const pagesOfFroms = new WeakMap<Engraved, Map<string, number>>();

export function pageOfFrom(engraved: Engraved, from: string): number | undefined {
  let pages = pagesOfFroms.get(engraved);
  if (!pages) {
    const made = new Map<string, number>();
    const walk = (value: unknown, page: number): void => {
      if (Array.isArray(value)) for (const one of value) walk(one, page);
      else if (value && typeof value === 'object')
        for (const [key, one] of Object.entries(value))
          if (key === 'from' && typeof one === 'string') {
            if (!made.has(one)) made.set(one, page);
          } else walk(one, page);
    };
    engraved.pages.forEach((page, index) => page.systems.forEach(system => walk(system.sign, index)));
    pagesOfFroms.set(engraved, made);
    pages = made;
  }
  return pages.get(from);
}

/* marks the notes, chords and rests that are selected, wherever they are drawn */
export const mark = (within: Element, picked: string): void => markAs(within, 'me-picked', selectedFroms(picked));

/* Gives the signs written at froms a class, and takes it from the others; a beam has it where every note it joins
   has it. */
export function markAs(within: Element, name: string, froms: Iterable<string>): void {
  within.querySelectorAll(`.${name}`).forEach(one => one.classList.remove(name));
  for (const from of froms)
    within
      .querySelectorAll(`[data-from="${CSS.escape(from)}"]:not([data-sign^="staff-"])`)
      .forEach(one => one.classList.add(name));
  for (const beam of within.querySelectorAll('.vf-beam[data-signs]')) {
    const svg = beam.closest('svg');
    const all = beam
      .getAttribute('data-signs')!
      .split(' ')
      .every(id => svg?.querySelector(`[data-sign="${id}"]`)?.classList.contains(name));
    if (all) beam.classList.add(name);
  }
}
