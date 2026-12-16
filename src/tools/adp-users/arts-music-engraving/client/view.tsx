/* What the Music Engraving Designer looks like (etalii.adp spec 120, FR-018, FR-019, FR-024, FR-026, FR-017): the pages
   of one book of the score, engraved on its paper, one page at a time, two side by side or all of them one under the
   other. The bar above them chooses the book and the way the pages show and says which page is in sight; the bar at the
   bottom right zooms, and Fit shows a whole page, or the width of the pages where they show one under the other. A page
   is drawn the first time it comes near the sight, and only again where the score changed. What the score holds and
   the designer keeps without drawing is named above the pages, hatched. A click on a note, chord or rest marks it. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Steady, ZoomBar, type Shown } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { engraving, UNIT, type Engraving } from '../../library-vexflow/client/public';
import type { Engraved, EngravedPage } from './engrave/engrave';
import { bookName, engravedOf, fromOfSign, scoreOf, signOf } from './shared';

/* how the pages show: one at a time, two side by side, or all one under the other */
export type PageMode = 'one' | 'side' | 'continuous';
const MODES: readonly (readonly [PageMode, string, string])[] = [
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
const GAP = 16;
/* how far it zooms in and out, as a factor of the size the page has on paper */
const LEAST = 0.2;
const MOST = 4;
const STEP = 1.2;
/* the pixels of a millimetre on a screen of 96 pixels to the inch: what 100% is */
const PIXELS_PER_MM = 96 / 25.4;

/* VexFlow and Bravura, loaded the first time a score is shown */
let loaded: Engraving | undefined;

export const MusicPages = ({
  host,
  item,
  doc,
  picked,
  pick,
  look,
  keep,
}: Shown<{ text: string }> & { look: Look; keep: (look: Look) => void }): VNode => {
  const [engraver, setEngraver] = useState<Engraving | undefined>(loaded);
  const [, arrived] = useState(0);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    if (engraver) return;
    let current = true;
    engraving().then(
      done => {
        loaded = done;
        if (current) setEngraver(done);
      },
      (error: unknown) => current && setFailed(String(error)),
    );
    return () => void (current = false);
  }, []);
  /* a file the score includes that arrives draws the score again */
  useEffect(() => host.hierarchy.onArrive(() => arrived(count => count + 1)), []);
  const room = useRef<HTMLDivElement>(null);
  const [roomSize, setRoomSize] = useState({ width: 800, height: 600 });
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) return;
    const measure = (): void => setRoomSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [!!room.current]);

  if (!doc) return <div class="tool me" />;
  if (failed) return <div class="tool me me-note">The engraver could not be loaded: {failed}</div>;
  const read = scoreOf(host, item, doc.text);
  const books = read.score.books;
  const bookIndex = Math.min(look.book, Math.max(0, books.length - 1));
  const engraved = engraver ? engravedOf(item, read, bookIndex, engraver.bravura) : undefined;
  const gaps = [...new Set(read.score.gaps.map(gap => gap.construct))];
  return (
    <div class="tool me" tabIndex={-1}>
      <div class="me-bar-room">
        <Steady>
          <div class="tb me-bar">
            {books.length > 1 ? (
              <select
                class="in me-book"
                title="The book of the score that shows"
                value={String(bookIndex)}
                onChange={event =>
                  keep({ ...look, book: Number((event.currentTarget as HTMLSelectElement).value), page: 0 })
                }
              >
                {books.map((book, index) => (
                  <option key={book.id} value={String(index)}>
                    {bookName(book)}
                  </option>
                ))}
              </select>
            ) : (
              <span class="me-title">{books[0] ? bookName(books[0]) : 'No music'}</span>
            )}
            <span class="sp" />
            {MODES.map(([mode, title, icon]) => (
              <button
                key={mode}
                class={`ib${look.mode === mode ? ' on' : ''}`}
                data-mode={mode}
                title={title}
                onClick={() => keep({ ...look, mode })}
              >
                {ico(icon)}
              </button>
            ))}
            <PageIndicator engraved={engraved} look={look} keep={keep} room={room} />
          </div>
        </Steady>
      </div>
      {gaps.length ? (
        <div class="me-gaps" title="These are kept in the file as they are, and not drawn">
          Not drawn: {gaps.join(', ')}
        </div>
      ) : null}
      {read.waiting ? <div class="me-note">Reading the files the score includes</div> : null}
      <div class="me-room" ref={room}>
        {engraved && engraver ? (
          <Pages
            engraved={engraved}
            engraver={engraver}
            look={look}
            keep={keep}
            room={roomSize}
            picked={picked}
            pick={pick}
          />
        ) : engraver && !books.length ? (
          <div class="me-note">This file holds no music to engrave.</div>
        ) : null}
      </div>
      {engraved ? (
        <ZoomBar
          id="me-zoom"
          says={`${Math.round(zoomOf(look, engraved, roomSize) * 100)}%`}
          out={
            zoomOf(look, engraved, roomSize) > LEAST
              ? () => keep({ ...look, zoom: zoomed(look, engraved, roomSize, 1 / STEP) })
              : undefined
          }
          into={
            zoomOf(look, engraved, roomSize) < MOST
              ? () => keep({ ...look, zoom: zoomed(look, engraved, roomSize, STEP) })
              : undefined
          }
          fit={() => keep({ ...look, zoom: null })}
          fits={look.mode === 'continuous' ? 'Fit the width of the pages' : 'Fit the page'}
        />
      ) : null}
    </div>
  );
};

/* how many pages stand side by side */
const across = (mode: PageMode): number => (mode === 'side' ? 2 : 1);

/* the zoom as a factor of the page's size on paper: the one kept, else the one that fits the room */
function zoomOf(look: Look, engraved: Engraved, room: { width: number; height: number }): number {
  if (look.zoom !== null) return look.zoom;
  const { sheet } = engraved;
  const paper = (spaces: number): number => (spaces / sheet.perMillimetre) * PIXELS_PER_MM;
  const columns = across(look.mode);
  const wide = (room.width - GAP * (columns + 1)) / (columns * paper(sheet.width));
  const high = (room.height - GAP * 2) / paper(sheet.height);
  const fitted = look.mode === 'continuous' ? wide : Math.min(wide, high);
  return Math.max(LEAST, Math.min(MOST, fitted));
}
const zoomed = (look: Look, engraved: Engraved, room: { width: number; height: number }, by: number): number =>
  Math.max(LEAST, Math.min(MOST, zoomOf(look, engraved, room) * by));

/* "Page 3 of 18", and the buttons that turn to the page before and after */
const PageIndicator = ({
  engraved,
  look,
  keep,
  room,
}: {
  engraved: Engraved | undefined;
  look: Look;
  keep: (look: Look) => void;
  room: { current: HTMLDivElement | null };
}): VNode | null => {
  if (!engraved) return null;
  const count = engraved.pages.length;
  const page = Math.min(look.page, count - 1);
  const step = across(look.mode);
  const go = (to: number): void => {
    const next = Math.max(0, Math.min(count - 1, to));
    keep({ ...look, page: next });
    if (look.mode !== 'one') room.current?.querySelector(`[data-page="${next}"]`)?.scrollIntoView({ block: 'start' });
  };
  return (
    <span class="me-pages">
      <button class="ib" title="The page before" disabled={page <= 0} onClick={() => go(page - step)}>
        {ico('left')}
      </button>
      <span class="me-page-is">
        Page {page + 1} of {count}
      </span>
      <button class="ib" title="The page after" disabled={page + step > count - 1} onClick={() => go(page + step)}>
        {ico('right')}
      </button>
    </span>
  );
};

/* the pages of the book that show, each drawn when it first comes near the sight */
const Pages = ({
  engraved,
  engraver,
  look,
  keep,
  room,
  picked,
  pick,
}: {
  engraved: Engraved;
  engraver: Engraving;
  look: Look;
  keep: (look: Look) => void;
  room: { width: number; height: number };
  picked: string;
  pick: (element: string) => void;
}): VNode => {
  const zoom = zoomOf(look, engraved, room);
  const { sheet } = engraved;
  /* a staff space in pixels, at this zoom */
  const space = (zoom * PIXELS_PER_MM) / sheet.perMillimetre;
  const one = Math.min(look.page, engraved.pages.length - 1);
  const shown = look.mode === 'one' ? [one] : engraved.pages.map((_, index) => index);
  const holder = useRef<HTMLDivElement>(null);
  /* which pages are drawn, for the engraving they were drawn of */
  const drawn = useMemo(() => new Set<number>(), [engraved]);
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLDivElement;
          const number = Number(target.dataset.page);
          if (drawn.has(number)) continue;
          drawn.add(number);
          drawPage(target.querySelector<HTMLDivElement>('.me-ink')!, engraved.pages[number]!, engraved, engraver);
          mark(target, picked);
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
  const pressed = (event: PointerEvent): void => {
    const scroller = holder.current?.parentElement;
    if (!scroller) return;
    if (event.button === 2) {
      const start = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
      let moved = false;
      const move = (to: PointerEvent): void => {
        moved ||= Math.abs(to.clientX - start.x) + Math.abs(to.clientY - start.y) > 3;
        scroller.scrollLeft = start.left - (to.clientX - start.x);
        scroller.scrollTop = start.top - (to.clientY - start.y);
      };
      const up = (): void => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        if (moved) addEventListener('contextmenu', stop => stop.preventDefault(), { once: true, capture: true });
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      return;
    }
    if (event.button !== 0) return;
    const from = signAt(event.clientX, event.clientY);
    pick(from ? signOf(from) : '');
  };
  const width = sheet.width * space;
  const height = sheet.height * space;
  return (
    <div
      class={`me-pages-of me-${look.mode}`}
      ref={holder}
      style={`gap:${GAP}px;padding:${GAP}px;grid-template-columns:repeat(${across(look.mode)}, ${width}px)`}
      onPointerDown={pressed}
    >
      {shown.map(index => (
        <div
          key={`${look.book}-${index}`}
          class="me-sheet"
          data-page={String(index)}
          style={`width:${width}px;height:${height}px`}
        >
          <div
            class="me-ink"
            style={`width:${sheet.width * UNIT}px;height:${sheet.height * UNIT}px;transform:scale(${space / UNIT})`}
          />
        </div>
      ))}
    </div>
  );
};

/* draws a page's titles and systems into its element, in VexFlow's units: the page is zoomed as a whole */
function drawPage(target: HTMLDivElement, page: EngravedPage, engraved: Engraved, engraver: Engraving): void {
  target.replaceChildren();
  for (const title of page.titles) {
    const line = document.createElement('div');
    line.className = 'me-heading';
    line.textContent = title.text;
    const shift = title.align === 'center' ? '-50%' : title.align === 'right' ? '-100%' : '0';
    line.style.cssText =
      `left:${title.x * UNIT}px;top:${(title.y - title.size) * UNIT}px;font-size:${title.size * UNIT}px;` +
      `transform:translateX(${shift});${title.italic ? 'font-style:italic;' : ''}`;
    target.append(line);
  }
  for (const system of page.systems) {
    const place = document.createElement('div');
    place.className = 'me-system';
    target.append(place);
    try {
      const drawn = engraver.draw(place, system.sign);
      drawn.element.setAttribute('viewBox', `0 0 ${system.sign.width * UNIT} ${drawn.height * UNIT}`);
      drawn.element.setAttribute('width', String(system.sign.width * UNIT));
      drawn.element.setAttribute('height', String(drawn.height * UNIT));
      place.style.cssText = `left:${system.x * UNIT}px;top:${(system.y - drawn.top) * UNIT}px`;
    } catch (error) {
      place.className = 'me-system me-unsaid';
      place.textContent = `Bars ${system.firstBar} to ${system.lastBar} could not be drawn: ${String(error)}`;
      place.style.cssText = `left:${system.x * UNIT}px;top:${system.y * UNIT}px;font-size:${2 * UNIT}px`;
    }
  }
  /* the number of every page after the first, at its top, outside the margin */
  if (page.number > 1) {
    const number = document.createElement('div');
    number.className = 'me-number';
    number.textContent = String(page.number);
    const { sheet } = engraved;
    number.style.cssText = `right:${sheet.right * UNIT}px;top:${(sheet.top / 2) * UNIT}px;font-size:${2 * UNIT}px`;
    target.append(number);
  }
}

/* the note, chord or rest under a point of the page, never the staff it is on: where the boxes of several are there, as
   a long rest's is over the notes of other voices, the smallest */
function signAt(x: number, y: number): string | undefined {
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

/* marks the note, chord or rest that is picked, wherever it is drawn */
function mark(within: Element, picked: string): void {
  within.querySelectorAll('.me-picked').forEach(one => one.classList.remove('me-picked'));
  const from = fromOfSign(picked);
  if (!from) return;
  within
    .querySelectorAll(`[data-from="${CSS.escape(from)}"]:not([data-sign^="staff-"])`)
    .forEach(one => one.classList.add('me-picked'));
}
