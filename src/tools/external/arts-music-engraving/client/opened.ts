/* The Music Engraving Designer (etalii.adp spec 120): the score is the text of its file, read with the files it
   includes, and shown as the pages of sheet music its engraver lays out (opened.tsx). Which book shows, how its pages
   show, the zoom and the page in sight are kept as the page keeps the look of a document. A new score starts as the
   starter says (disk/starter.ts). */
import { h, type VNode } from 'preact';
import {
  pickedOf,
  toolBy,
  type Shown,
  type Tool,
  moveButton,
  addsToSelection,
  idsOf,
  toggled,
} from '../../../../core/client/common/tool/kit';
import { starter } from '../disk/starter';
import { signSheet } from './properties';
import { edit } from './operations';
import { scoreOf, signOf, selectedFroms } from './shared';
import { toolboxGroups } from './toolbox.tsx';
import { entryEdit } from './toolbox';
import { engraving, type Engraving, UNIT } from '../../../libraries/library-vexflow/client/public';
import type { Engraved, EngravedPage } from './engrave/engrave';
import { useRef, useMemo, useEffect, useState } from 'preact/hooks';
import { sounding as soundingNow } from './play';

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

/* what Pages shows and what its events do, worked out before it is drawn */
export function usePages({
  engraved,
  engraver,
  look,
  keep,
  room,
  picked,
  pick,
  menu,
}: {
  engraved: Engraved;
  engraver: Engraving;
  look: Look;
  keep: (look: Look) => void;
  room: { width: number; height: number };
  picked: string;
  pick: (element: string) => void;
  menu: (x: number, y: number, under: string | undefined) => void;
}) {
  const zoom = zoomOf(look, engraved, room);
  const { sheet } = engraved;
  /* a staff space in pixels, at this zoom */
  const space = (zoom * PIXELS_PER_MM) / sheet.perMillimetre;
  const one = Math.min(look.page, engraved.pages.length - 1);
  const shown = look.mode === 'one' ? [one] : engraved.pages.map((_, index) => index);
  const holder = useRef<HTMLDivElement>(null);
  /* which sheets are drawn, for the engraving they were drawn of: a page turned to again in a sheet of its own is
     drawn again */
  const drawn = useMemo(() => new WeakSet<Element>(), [engraved]);
  /* what is selected when a page is drawn, which may be chosen after the engraving it is drawn of, as what the first
     edit of a new score adds is */
  const pickedNow = useRef(picked);
  pickedNow.current = picked;
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLDivElement;
          const number = Number(target.dataset.page);
          if (drawn.has(target)) continue;
          drawn.add(target);
          drawPage(target.querySelector<HTMLDivElement>('.me-ink')!, engraved.pages[number]!, engraved, engraver);
          mark(target, pickedNow.current);
          markSounding(target, soundingNow());
        }
      },
      { root: element.parentElement, rootMargin: '100% 0px' },
    );
    element.querySelectorAll('.me-sheet').forEach(page => observer.observe(page));
    return () => observer.disconnect();
  }, [engraved, look.mode, look.mode === 'one' ? look.page : -1]);
  /* the page in sight, kept as the person scrolls */
  useEffect(() => {
    const scroller = holder.current?.parentElement;
    if (!scroller || look.mode === 'one') return;
    const scrolled = (): void => {
      const middle = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
      let page = 0;
      for (const sheetElement of scroller.querySelectorAll<HTMLElement>('.me-sheet'))
        if (sheetElement.getBoundingClientRect().top <= middle) page = Number(sheetElement.dataset.page);
      if (page !== look.page) keep({ ...look, page });
    };
    scroller.addEventListener('scroll', scrolled, { passive: true });
    return () => scroller.removeEventListener('scroll', scrolled);
  }, [look]);
  /* Ctrl (or Cmd) and the wheel, and so a pinch of a touchpad, zoom; the wheel alone turns the pages */
  useEffect(() => {
    const scroller = holder.current?.parentElement;
    if (!scroller) return;
    const wheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const by = Math.exp(-event.deltaY / 300);
      keep({ ...look, zoom: Math.max(LEAST, Math.min(MOST, zoom * by)) });
    };
    scroller.addEventListener('wheel', wheel, { passive: false });
    return () => scroller.removeEventListener('wheel', wheel);
  }, [look, zoom]);
  useEffect(() => {
    if (holder.current) mark(holder.current, picked);
  }, [picked, engraved]);
  /* the pages move with the right button held, as every canvas does (Settings, Canvas) */
  const [frame, framed] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  /* The mouse as on every canvas: the button that moves the canvas (Settings, Canvas) moves the pages, a right click
     that did not move opens the context menu, a click selects a sign (Shift or Ctrl adds it or takes it out), and a left
     drag from beside the signs draws a frame that selects what it touches. */
  /* what a click would select shows under the pointer, looked up once a frame */
  const hovering = useRef(0);
  const hovered = (event: PointerEvent): void => {
    if (event.buttons || hovering.current) return;
    const { clientX, clientY } = event;
    hovering.current = requestAnimationFrame(() => {
      hovering.current = 0;
      const under = signAt(clientX, clientY);
      if (holder.current) markAs(holder.current, 'me-hover', under ? [under] : []);
    });
  };
  const pressed = (event: PointerEvent): void => {
    const scroller = holder.current?.parentElement;
    if (!scroller || !holder.current) return;
    (scroller.closest('.me') as HTMLElement | null)?.focus({ preventScroll: true });
    const under = signAt(event.clientX, event.clientY);
    const start = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
    if (event.button === moveButton() || event.button === CONTEXT_BUTTON) {
      let moved = false;
      const moves = event.button === moveButton();
      const move = (to: PointerEvent): void => {
        moved ||= Math.abs(to.clientX - start.x) + Math.abs(to.clientY - start.y) > 3;
        if (!moves) return;
        scroller.scrollLeft = start.left - (to.clientX - start.x);
        scroller.scrollTop = start.top - (to.clientY - start.y);
      };
      const up = (): void => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      if (event.button === CONTEXT_BUTTON)
        addEventListener(
          'contextmenu',
          menuEvent => {
            menuEvent.preventDefault();
            if (!moved) menu(menuEvent.clientX, menuEvent.clientY, under);
          },
          { once: true, capture: true },
        );
      return;
    }
    if (event.button !== 0) return;
    const adds = addsToSelection(event);
    const ids = idsOf(picked);
    if (under) {
      pick(adds ? pickedOf(toggled(ids, signOf(under))) : signOf(under));
      return;
    }
    const box = holder.current.getBoundingClientRect();
    const corner = { x: event.clientX - box.left, y: event.clientY - box.top };
    let dragged = false;
    const move = (to: PointerEvent): void => {
      const x = to.clientX - box.left;
      const y = to.clientY - box.top;
      dragged ||= Math.abs(x - corner.x) + Math.abs(y - corner.y) > 3;
      if (dragged)
        framed({
          x: Math.min(x, corner.x),
          y: Math.min(y, corner.y),
          width: Math.abs(x - corner.x),
          height: Math.abs(y - corner.y),
        });
    };
    const up = (to: PointerEvent): void => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      framed(null);
      if (!dragged) {
        if (!adds) pick('');
        return;
      }
      const left = Math.min(to.clientX, start.x);
      const right = Math.max(to.clientX, start.x);
      const top = Math.min(to.clientY, start.y);
      const bottom = Math.max(to.clientY, start.y);
      const touched = [...holder.current!.querySelectorAll('[data-from]:not([data-sign^="staff-"])')]
        .filter(sign => {
          const at = sign.getBoundingClientRect();
          return at.right >= left && at.left <= right && at.bottom >= top && at.top <= bottom;
        })
        .map(sign => signOf(sign.getAttribute('data-from')!));
      pick(pickedOf(adds ? [...new Set([...ids, ...touched])] : [...new Set(touched)]));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const width = sheet.width * space;
  const height = sheet.height * space;
  return { sheet, space, shown, holder, frame, hovered, pressed, width, height, look };
}
