/* What the Music Engraving Designer looks like (etalii.adp spec 120, FR-018, FR-019, FR-024, FR-026, FR-017): the pages
   of one book of the score, engraved on its paper, one page at a time, two side by side or all of them one under the
   other. The bar above them chooses the book and the way the pages show and says which page is in sight; the bar at the
   bottom right zooms, and Fit shows a whole page, or the width of the pages where they show one under the other. A page
   is drawn the first time it comes near the sight, and only again where the score changed. What the score holds and
   the designer keeps without drawing is named above the pages, hatched. A click on a note, chord or rest marks it. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pickedOf, Side, ZoomBar, type MenuEntry, type Shown } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { UNIT, type Engraving } from '../../../libraries/library-vexflow/client/public';
import type { Engraved } from './engrave/engrave';
import { exportPdf, exportSvg } from './export';
import { play, stop } from './play';
import { beside, startOfEmpty } from '../format/edit';
import {
  COMMANDS,
  DURATION_KEYS,
  durationCommand,
  INSTRUMENTS,
  instrumentCommand,
  REMOVE_INSTRUMENT,
  run,
  typedCommand,
  type Command,
} from './operations';
import { bookName, engravedOf, includersOf, isPart, onAhead, onRepick, scoreOf, selectedFroms, signOf } from './shared';
import {
  viewWith,
  loadEngraving,
  MODES,
  type Look,
  GAP,
  LEAST,
  MOST,
  STEP,
  loaded,
  across,
  zoomOf,
  zoomed,
  markSounding,
  pageOfFrom,
  markAs,
  usePages,
} from './opened';

export const MusicPages = ({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  look,
  keep,
}: Shown<{ text: string }> & { look: Look; keep: (look: Look) => void }): VNode => {
  const [engraver, setEngraver] = useState<Engraving | undefined>(loaded);
  const [, arrived] = useState(0);
  const [failed, setFailed] = useState('');
  /* whether the preview plays; it stops when the score is closed */
  const [sounding, setSounding] = useState(false);
  useEffect(() => () => stop(), []);
  useEffect(() => {
    if (engraver) return;
    let current = true;
    loadEngraving().then(
      done => {
        if (current) setEngraver(done);
      },
      (error: unknown) => current && setFailed(String(error)),
    );
    return () => void (current = false);
  }, []);
  /* a file the score includes that arrives draws the score again */
  useEffect(() => host.hierarchy.onArrive(() => arrived(count => count + 1)), []);
  /* an edit shows what it writes at once */
  useEffect(() => onAhead(() => arrived(count => count + 1)), []);
  /* what an edit of the Properties changed stays selected, where it is written now; a selection that is already so is
     left as it is, as selecting again draws the Properties again under the person typing in them */
  const selected = useRef(picked);
  selected.current = picked;
  const picking = useRef(pick);
  picking.current = pick;
  useEffect(
    () =>
      onRepick((id, froms) => {
        const now = froms.length ? pickedOf(froms.map(signOf)) : '';
        if (id === item.id && now && now !== selected.current) picking.current(now);
      }),
    [item.id],
  );
  const room = useRef<HTMLDivElement>(null);
  const following = useRef<{ engraved: Engraved | undefined; look: Look }>({ engraved: undefined, look });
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
  const shownBook = books[bookIndex] ? bookName(books[bookIndex]) : '';
  const gaps = [...new Set(read.score.gaps.map(gap => gap.construct))];
  const text = doc.text;
  const froms = selectedFroms(picked);
  /* What sounds is marked where it is written, and the pages follow it: the page it is on is turned to, or scrolled
     into sight. Read through a ref, as playing outlives this drawing. */
  following.current = { engraved, look };
  const follow = (heard: ReadonlySet<string>): void => {
    const within = room.current;
    if (!within) return;
    markSounding(within, heard);
    const now = following.current;
    const first = [...heard][0];
    if (!first || !now.engraved) return;
    const page = pageOfFrom(now.engraved, first);
    if (page === undefined) return;
    if (now.look.mode === 'one') {
      if (page !== now.look.page) keep({ ...now.look, page });
      return;
    }
    const scroller = within.querySelector('.me-pages-of')?.parentElement;
    const shown = within.querySelector('.me-sounding') ?? within.querySelector(`[data-page="${page}"]`);
    if (!scroller || !shown) return;
    const box = shown.getBoundingClientRect();
    const sight = scroller.getBoundingClientRect();
    if (box.top < sight.top || box.bottom > sight.bottom) shown.scrollIntoView({ block: 'center' });
  };
  const act = (command: Command, on: readonly string[] = froms): void => {
    if (locked) return;
    /* what was edited stays selected, where it is written now; once it is written it is selected again only if the
       person picked nothing else meanwhile */
    let chosen: string | undefined;
    const select = (now: readonly string[] | undefined): void => {
      if (now?.length) pick((chosen = pickedOf(now.map(signOf))));
    };
    void run(host, item, text, command, on, select).then(now => {
      if (chosen === undefined || selected.current === chosen) select(now);
    });
  };
  /* the context menu of what is selected; a sign right-clicked outside the selection is selected alone first */
  const menu = (x: number, y: number, under: string | undefined): void => {
    const on = under && !froms.includes(under) ? [under] : froms;
    if (under && !froms.includes(under)) pick(signOf(under));
    const entry = (command: Command): MenuEntry => ({
      label: command.label,
      shortcut: command.shortcut,
      disabled: locked || (!on.length && !command.always) || (command.needs === 'two' && on.length < 2),
      action: () => act(command, on),
    });
    host.shell.menu(
      [
        entry(COMMANDS.up),
        entry(COMMANDS.down),
        entry(COMMANDS.octaveUp),
        entry(COMMANDS.octaveDown),
        '-',
        {
          label: 'Change Duration',
          icon: 'hourglass',
          disabled: locked || !on.length,
          submenu: [0, 1, 2, 3, 4, 5].flatMap(log => [0, 1].map(dots => entry(durationCommand(log, dots)))),
        },
        entry(COMMANDS.tie),
        entry(COMMANDS.slur),
        entry(COMMANDS.unmark),
        '-',
        entry(COMMANDS.chord),
        entry(COMMANDS.voices),
        '-',
        entry(COMMANDS.rest),
        '-',
        {
          label: 'Add Instrument',
          icon: 'plus',
          disabled: locked,
          submenu: INSTRUMENTS.map(([name, clef]) => entry(instrumentCommand(name, clef))),
        },
        entry(REMOVE_INSTRUMENT),
        '-',
        {
          label: 'Export Page as SVG',
          icon: 'download',
          disabled: !engraved || !engraver,
          action: () =>
            engraved &&
            engraver &&
            void exportSvg(host, item, engraved, engraver, Math.min(look.page, engraved.pages.length - 1), shownBook),
        },
        {
          label: 'Export Book as PDF',
          icon: 'download',
          disabled: !engraved || !engraver,
          action: () => engraved && engraver && void exportPdf(host, item, engraved, engraver, shownBook),
        },
      ],
      x,
      y,
    );
  };
  /* the keys of what is selected: the arrows move it a step (with Ctrl an octave), the numbers set its duration (with
     Shift a dotted one), Delete makes it rest, Escape selects nothing and Ctrl+A every note of the book */
  const keys = (event: KeyboardEvent): void => {
    const control = event.ctrlKey || event.metaKey;
    const command =
      event.key === 'ArrowUp'
        ? control
          ? COMMANDS.octaveUp
          : COMMANDS.up
        : event.key === 'ArrowDown'
          ? control
            ? COMMANDS.octaveDown
            : COMMANDS.down
          : event.key === 'Delete' || event.key === 'Backspace'
            ? COMMANDS.rest
            : DURATION_KEYS[event.code.replace('Digit', '')] !== undefined && !control
              ? durationCommand(DURATION_KEYS[event.code.replace('Digit', '')]!, event.shiftKey ? 1 : 0)
              : undefined;
    if (command && froms.length) {
      event.preventDefault();
      act(command);
      return;
    }
    /* typing: a note name, r, a dot, + or - (research R7) */
    const typed = !control && !event.altKey ? typedCommand(event.key) : undefined;
    /* on an empty score a note name or r typed with nothing selected fills its first bar */
    const empty = typed && !froms.length && /^[a-gr]$/.test(event.key) ? startOfEmpty(read.texts) : undefined;
    if (typed && (froms.length || empty)) {
      event.preventDefault();
      act(typed, froms.length ? froms : [empty!]);
      return;
    }
    /* Left and Right move the selection to the note before or after it in its voice */
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && froms.length && !control) {
      event.preventDefault();
      const next = beside(read.texts, froms.at(-1)!, event.key === 'ArrowRight' ? 1 : -1);
      if (next) pick(signOf(next));
      return;
    }
    if (event.key === 'Escape' && picked) {
      event.preventDefault();
      pick('');
    }
    if (control && event.key.toLowerCase() === 'a' && room.current) {
      event.preventDefault();
      const all = [...room.current.querySelectorAll('[data-from]:not([data-sign^="staff-"])')].map(sign =>
        signOf(sign.getAttribute('data-from')!),
      );
      pick(pickedOf([...new Set(all)]));
    }
  };
  return (
    <div class="tool me" tabIndex={-1} onKeyDown={keys}>
      <Side>
        <span class="me-bar whole">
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
          ) : null}
          <button
            class={`ib me-play${sounding ? ' on' : ''}`}
            data-play={sounding ? 'stop' : 'play'}
            title={sounding ? 'Stop' : froms.length ? 'Play from the selected note' : 'Play'}
            disabled={!books[bookIndex]}
            onClick={() => {
              if (sounding) stop();
              else if (books[bookIndex]) {
                play(
                  books[bookIndex],
                  froms,
                  () => setSounding(false),
                  heard => follow(heard),
                );
                setSounding(true);
              }
            }}
          >
            {ico(sounding ? 'stop' : 'play')}
          </button>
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
        </span>
      </Side>
      {gaps.length ? (
        <div class="me-gaps" title="These are kept in the file as they are, and not drawn">
          Not drawn: {gaps.join(', ')}
        </div>
      ) : null}
      {read.waiting ? <div class="me-note">Reading the files the score includes</div> : null}
      {isPart(item, doc.text) ? <PartOf names={includersOf(host, item)} /> : null}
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
            menu={menu}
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
const Pages = (props: {
  engraved: Engraved;
  engraver: Engraving;
  look: Look;
  keep: (look: Look) => void;
  room: { width: number; height: number };
  picked: string;
  pick: (element: string) => void;
  menu: (x: number, y: number, under: string | undefined) => void;
}): VNode => {
  const { sheet, space, shown, holder, frame, hovered, pressed, width, height, look } = usePages(props);

  return (
    <div
      class={`me-pages-of me-${look.mode}`}
      ref={holder}
      style={`gap:${GAP}px;padding:${GAP}px;grid-template-columns:repeat(${across(look.mode)}, ${width}px)`}
      onPointerDown={pressed}
      onPointerMove={hovered}
      onPointerLeave={() => holder.current && markAs(holder.current, 'me-hover', [])}
    >
      {frame ? (
        <div
          class="me-frame"
          style={`left:${frame.x}px;top:${frame.y}px;width:${frame.width}px;height:${frame.height}px`}
        />
      ) : null}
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

/* what a file of parts says above its music: that each staff is the music of a variable, and which scores include it */
const PartOf = ({ names }: { names: readonly string[] }): VNode => (
  <div class="me-note me-part">
    Each staff is the music of a variable of this file.{' '}
    {names.length ? `Included by ${names.join(', ')}.` : 'No score of this level includes it.'}
  </div>
);

/* the tool, drawn with this template */
export const view = viewWith({ MusicPages });
