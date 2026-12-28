/* The engraved pages of a score: loading what draws them, the zoom, and what is chosen on them. */
import { type Engraving, engraving } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import {
  type DrawnMusicPages,
  GAP,
  LEAST,
  type Look,
  MOST,
  PIXELS_PER_MM,
  type PageMode,
  markSounding,
  pageOfFrom,
} from '../opened';
import type { Engraved } from '../engrave/engrave';
import {
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Shown,
  pickedOf,
} from '../../../../../../core/client/portal/tool/kit';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { stop } from '../sound/play';
import { bookName, engravedOf, onAhead, onRepick, scoreOf, selectedFroms, signOf } from '../shared';
import {
  COMMANDS,
  type Command,
  DURATION_KEYS,
  INSTRUMENTS,
  REMOVE_INSTRUMENT,
  durationCommand,
  instrumentCommand,
  run,
  typedCommand,
} from '../operations';
import { exportPdf, exportSvg } from '../export';
import { present } from '../../../../../../core/platform/present';
import { beside, startOfEmpty } from '../../format/edit';

/* VexFlow and Bravura, loaded the first time a score is shown */
let loaded: Engraving | undefined;

/* loads them, and keeps them for the next score */
export const loadEngraving = (): Promise<Engraving> => engraving().then(done => (loaded = done));

/* how many pages stand side by side */
export const across = (mode: PageMode): number => (mode === 'side' ? 2 : 1);

/* the zoom as a factor of the page's size on paper: the one kept, else the one that fits the room */
export function zoomOf(look: Look, engraved: Engraved, room: { width: number; height: number }): number {
  if (look.zoom !== null) {
    return look.zoom;
  }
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

/* what MusicPages shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useMusicPages({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  look,
  keep,
}: Shown<{ text: string }> & { look: Look; keep: (look: Look) => void }): DrawnMusicPages {
  const [engraver, setEngraver] = useState<Engraving | undefined>(loaded);
  const [, arrived] = useState(0);
  const [failed, setFailed] = useState('');
  /* whether the preview plays; it stops when the score is closed */
  const [sounding, setSounding] = useState(false);
  useEffect(
    () => () => {
      stop();
    },
    [],
  );
  useEffect(() => {
    if (engraver) {
      return;
    }
    let current = true;
    loadEngraving().then(
      done => {
        if (current) {
          setEngraver(done);
        }
      },
      (error: unknown) => {
        if (current) {
          setFailed(String(error));
        }
      },
    );
    return () => void (current = false);
  }, []);
  /* a file the score includes that arrives draws the score again */
  useEffect(
    () =>
      host.hierarchy.onArrive(() => {
        arrived(count => count + 1);
      }),
    [],
  );
  /* an edit shows what it writes at once */
  useEffect(
    () =>
      onAhead(() => {
        arrived(count => count + 1);
      }),
    [],
  );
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
        if (id === item.id && now && now !== selected.current) {
          picking.current(now);
        }
      }),
    [item.id],
  );
  const room = useRef<HTMLDivElement>(null);
  const following = useRef<{ engraved: Engraved | undefined; look: Look }>({ engraved: undefined, look });
  const [roomSize, setRoomSize] = useState({ width: 800, height: 600 });
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) {
      return;
    }
    const measure = (): void => {
      setRoomSize({ width: element.clientWidth, height: element.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [!!room.current]);
  if (!doc) {
    return { stop: 0 as const };
  }
  if (failed) {
    return { stop: 1 as const, failed };
  }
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
    if (!within) {
      return;
    }
    markSounding(within, heard);
    const now = following.current;
    const first = [...heard][0];
    if (!first || !now.engraved) {
      return;
    }
    const page = pageOfFrom(now.engraved, first);
    if (page === undefined) {
      return;
    }
    if (now.look.mode === 'one') {
      if (page !== now.look.page) {
        keep({ ...now.look, page });
      }
      return;
    }
    const scroller = within.querySelector('.me-pages-of')?.parentElement;
    const shown = within.querySelector('.me-sounding') ?? within.querySelector(`[data-page="${page}"]`);
    if (!scroller || !shown) {
      return;
    }
    const box = shown.getBoundingClientRect();
    const sight = scroller.getBoundingClientRect();
    if (box.top < sight.top || box.bottom > sight.bottom) {
      shown.scrollIntoView({ block: 'center' });
    }
  };
  const act = (command: Command, on: readonly string[] = froms): void => {
    if (locked) {
      return;
    }
    /* what was edited stays selected, where it is written now; once it is written it is selected again only if the
       person picked nothing else meanwhile */
    let chosen: string | undefined;
    const select = (now: readonly string[] | undefined): void => {
      if (now?.length) {
        pick((chosen = pickedOf(now.map(signOf))));
      }
    };
    void run(host, item, text, command, on, select).then(now => {
      if (chosen === undefined || selected.current === chosen) {
        select(now);
      }
    });
  };
  /* the context menu of what is selected; a sign right-clicked outside the selection is selected alone first */
  const menu = (x: number, y: number, under: string | undefined): void => {
    const on = under && !froms.includes(under) ? [under] : froms;
    if (under && !froms.includes(under)) {
      pick(signOf(under));
    }
    host.shell.menu(entriesOf(on), x, y);
  };
  /* what can be done to some signs: their context menu, whose keys are the score's while they are selected */
  const entriesOf = (on: readonly string[]): MenuEntry[] => {
    const entry = (command: Command): MenuEntry => ({
      label: command.label,
      shortcut: command.shortcut,
      disabled: locked || (!on.length && !command.always) || (command.needs === 'two' && on.length < 2),
      action: () => {
        act(command, on);
      },
    });
    return [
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
    ];
  };
  /* the keys of what is selected: the arrows move it a step (with Ctrl an octave), the numbers set its duration (with
     Shift a dotted one), Delete makes it rest, Escape selects nothing and Ctrl+A every note of the book */
  const keys: KeyScope = {
    commands: () => [
      ...(froms.length ? entriesOf(froms) : []),
      {
        label: 'Select All',
        shortcut: KEYS.selectAll,
        action: () => {
          const all = [...(room.current?.querySelectorAll('[data-from]:not([data-sign^="staff-"])') ?? [])].map(sign =>
            signOf(present(sign.getAttribute('data-from'), "sign.getAttribute('data-from')")),
          );
          pick(pickedOf([...new Set(all)]));
        },
      },
    ],
    keys: event => {
      const control = event.ctrlKey || event.metaKey;
      const log = DURATION_KEYS[event.code.replace('Digit', '')];
      if (log !== undefined && !control && !event.altKey && froms.length) {
        act(durationCommand(log, event.shiftKey ? 1 : 0));
        return true;
      }
      /* typing: a note name, r, a dot, + or - (research R7) */
      const typed = !control && !event.altKey ? typedCommand(event.key) : undefined;
      /* on an empty score a note name or r typed with nothing selected fills its first bar */
      const empty = typed && !froms.length && /^[a-gr]$/.test(event.key) ? startOfEmpty(read.texts) : undefined;
      if (typed && (froms.length || empty)) {
        act(typed, froms.length ? froms : [present(empty, 'empty')]);
        return true;
      }
      /* Left and Right move the selection to the note before or after it in its voice */
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && froms.length && !control && !event.altKey) {
        const next = beside(read.texts, present(froms.at(-1), 'froms.at(-1)'), event.key === 'ArrowRight' ? 1 : -1);
        if (next) {
          pick(signOf(next));
        }
        return true;
      }
      if (event.key === 'Escape' && picked) {
        pick('');
        return true;
      }
      return false;
    },
  };
  return {
    stop: 2 as const,
    host,
    item,
    doc,
    picked,
    pick,
    look,
    keep,
    engraver,
    sounding,
    setSounding,
    room,
    roomSize,
    read,
    books,
    bookIndex,
    engraved,
    gaps,
    froms,
    follow,
    menu,
    keys,
  };
}
