/* What the page of a calendar keeps and works out before it is drawn: what every canvas does (useDiagram), which view of
   it shows and which day, what is searched for, and what is dragged to another time at this moment. */
import {
  type Diagram,
  type MenuEntry,
  REVEAL,
  type Shown,
  type Together,
  reveal,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { CalendarDocument } from '../document';
import { DAY, nowHere } from '../disk/days';
import { type Finding, findingsOf } from '../format/findings';
import { type Entry, type Occurrence, type Span, nextOf, occurrencesIn } from '../format/occurrences';
import { addEntry } from '../format/operations';
import { matches } from '../format/search';
import { type Look, type ViewName, daysShown, keepLook, lookOf, nextFree } from './looking';
import { weekStart } from './settings';

export type CalendarShown = Shown<CalendarDocument> & {
  together?: Together | undefined;
  /* told what is searched for in a document, so that Select All selects what shows of it */
  searched: (doc: object, words: string) => void;
};
/** An entry that is dragged to another time, or a new one that is drawn, while the pointer is down. */
export interface Draft {
  /* the entry, by its id, and the day of the one of its times that is dragged; none of a new one */
  readonly id?: string;
  readonly day?: number;
  readonly to: Span;
}
export interface CalendarState extends Diagram<CalendarDocument, Finding> {
  readonly room: RefObject<HTMLDivElement | null>;
  readonly look: Look;
  readonly show: (to: Partial<Look>) => void;
  readonly starts: number;
  readonly from: number;
  readonly to: number;
  readonly now: { readonly day: number; readonly minute: number };
  readonly words: string;
  readonly search: (words: string) => void;
  /* the entries that are searched for, and every time they are there in what shows */
  readonly entries: readonly Entry[];
  readonly found: readonly Occurrence[];
  readonly draft: Draft | null;
  readonly draw: (draft: Draft | null) => void;
  /* the one time of the entry that is renamed which holds the field, and the day of it that is drawn first */
  readonly named: { readonly day: number; readonly on: number } | null;
  /* the colour of whoever else has an entry selected */
  readonly theirs: ReadonlyMap<string, string>;
  /* shows an entry at the next time it is there, and selects it */
  readonly goTo: (entry: Entry) => void;
  /* the menu of the calendar as a whole, at a moment of it where one is under the pointer */
  readonly everything: (at?: { readonly day: number; readonly minute?: number | undefined }) => MenuEntry[];
}

/* the minute it is, told again as it passes */
function useNow(): CalendarState['now'] {
  const [now, tell] = useState(() => nowHere());
  useEffect(() => {
    const each = setInterval(() => {
      tell(nowHere());
    }, 30_000);
    return () => {
      clearInterval(each);
    };
  }, []);
  return now;
}

/* the entry that is dragged where the pointer has it, and a new one that is drawn */
function drafted(found: readonly Occurrence[], draft: Draft | null): readonly Occurrence[] {
  if (!draft) {
    return found;
  }
  const day = Math.floor(draft.to.start / DAY);
  if (draft.id === undefined) {
    const entry = { id: '', title: 'New Entry', start: '', end: '' };
    return [...found, { entry, day, ...draft.to }];
  }
  return found.map(one =>
    one.entry.id === draft.id && one.day === draft.day ? { entry: one.entry, day, ...draft.to } : one,
  );
}

/** What the page of a calendar keeps. */
export function useCalendar(shown: CalendarShown): CalendarState {
  const { host, item, pick, searched } = shown;
  const [look, setLook] = useState(() => lookOf(host, item.id));
  const [words, search] = useState('');
  const [draft, draw] = useState<Draft | null>(null);
  const now = useNow();
  const diagram = useDiagram<CalendarDocument, Finding>(shown, {
    name: 'The calendar',
    field: '.cal-edit',
    busy: draft !== null,
    idOf: (doc, element) => (doc.entries.some(entry => entry.id === element) ? element : undefined),
    findings: findingsOf,
  });
  const { doc, renaming, plane: room, shared, run, no, offered } = diagram;
  if (doc) {
    searched(doc, words);
  }
  const starts = weekStart(host);
  const { from, to } = daysShown(look, starts);
  const show = (next: Partial<Look>): void => {
    const other = { ...look, ...next };
    setLook(other);
    keepLook(host, item.id, other);
  };
  /* what is named while it is not searched for, as an entry that was just added, shows as well */
  const entries = (doc?.entries ?? []).filter(entry => entry.id === renaming || matches(entry, words));
  const found = drafted(occurrencesIn(entries, from, to), draft);
  const goTo = (entry: Entry): void => {
    const next = nextOf(entry, now.day);
    if (next) {
      show({ day: next.day });
    }
    pick(entry.id);
  };
  useFoundAgain(shown, { room, doc, look, show, found, renaming, day: now.day });
  const naming = found.find(one => one.entry.id === renaming);
  const add = (label: string, icon: string, span: Span, repeats?: string): MenuEntry => ({
    label,
    icon,
    disabled: no,
    action: () => {
      run(d => addEntry(d, { ...span, ...(repeats ? { repeats } : {}) }), true);
    },
  });
  return {
    ...diagram,
    room,
    look,
    show,
    starts,
    from,
    to,
    now,
    words,
    search,
    entries,
    found,
    draft,
    draw,
    named: naming ? { day: naming.day, on: Math.max(from, naming.day) } : null,
    theirs: new Map(
      (shared?.others ?? []).flatMap(who => who.selection.map(id => [id, `var(--${who.colour})`] as const)),
    ),
    goTo,
    everything: at => {
      const start =
        at?.minute === undefined ? (at ? at.day * DAY + 9 * 60 : nextFree(look, starts)) : at.day * DAY + at.minute;
      const day = Math.floor(start / DAY) * DAY;
      const hour = { start, end: start + 60, entire: false };
      return [
        add('Add Entry', 'calendar', hour),
        add('Add Entire Day Entry', 'flag', { start: day, end: day + DAY, entire: true }),
        add('Add Recurring Entry', 'cycle', hour, 'weekly'),
        '-',
        ...(at && look.view !== 'day' ? [shows('Show This Day', 'day', at.day, show)] : []),
        shows('Show Today', look.view, now.day, show),
        ...offered(),
      ];
    },
  };
}
const shows = (label: string, view: ViewName, day: number, show: CalendarState['show']): MenuEntry => ({
  label,
  icon: 'clock',
  action: () => {
    show({ view, day });
  },
});

/* What brings an entry into view: one that is selected or named from elsewhere, as from the Problems, the Toolbox or a
   link of another document, where it is not in what shows. */
function useFoundAgain(
  { picked, pick }: Pick<CalendarShown, 'picked' | 'pick'>,
  {
    room,
    doc,
    look,
    show,
    found,
    renaming,
    day,
  }: Pick<CalendarState, 'room' | 'doc' | 'look' | 'show' | 'found' | 'renaming'> & { day: number },
): void {
  const bring = (id: string): void => {
    const next = doc?.entries.find(entry => entry.id === id);
    const at = next && (nextOf(next, look.day) ?? nextOf(next, day));
    if (at && !found.some(one => one.entry.id === id)) {
      show({ day: at.day });
    }
  };
  useEffect(() => {
    if (picked) {
      bring(picked);
    }
  }, [picked]);
  useEffect(() => {
    if (renaming) {
      bring(renaming);
      if (look.view === 'year') {
        show({ view: 'month' });
      }
    }
  }, [renaming]);
  useLayoutEffect(() => {
    if (picked && room.current) {
      /* what is in the head of the hours is always in view */
      reveal(room.current, `[data-el="${CSS.escape(picked)}"]:not(.cal-head *)`);
    }
  }, [picked, look.day, look.view]);
  /* a link asks for an entry by what stands for it (opened.tsx), which is there where the entry is not in view */
  useEffect(() => {
    const at = room.current;
    const asked = (event: Event): void => {
      const id = event.target instanceof HTMLElement ? event.target.dataset.item : undefined;
      if (id) {
        event.preventDefault();
        pick(id);
        bring(id);
      }
    };
    at?.addEventListener(REVEAL, asked);
    return () => {
      at?.removeEventListener(REVEAL, asked);
    };
  });
}
