/* What a calendar looks like: a bar that says what shows, goes on and back, chooses the day, the week, the month or the
   year, and searches; under it that view; and beside it what the search found. A collaboration shows whom the calendar
   is shared with, and what each has selected in their colour. */
import type { VNode } from 'preact';
import {
  PresenceRow,
  Search,
  StatusNote,
  SURFACE,
  Tab,
  TabStrip,
  Waiting,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Drawing } from './drawing';
import { gesturesOf } from './handling/gestures';
import { VIEWS, VIEW_NAMES, lookSaid, stepped } from './looking';
import { viewWith } from './opened';
import { type CalendarShown, useCalendar } from './use-calendar';
import { Found } from './views/found.tsx';
import { HoursView } from './views/hours.tsx';
import { MonthView } from './views/month.tsx';
import { YearView } from './views/year.tsx';

const Bar = ({ of: { state } }: { of: Drawing }): VNode => {
  const { look, show, starts, now, words, search } = state;
  const says = VIEW_NAMES[look.view].toLowerCase();
  return (
    <div class="tb cal-bar">
      <button
        type="button"
        class="btn cal-today"
        onClick={() => {
          show({ day: now.day });
        }}
      >
        Today
      </button>
      {([-1, 1] as const).map(by => (
        <button
          type="button"
          key={by}
          class={`ib ${by < 0 ? 'cal-back' : 'cal-on'}`}
          title={`${by < 0 ? 'Previous' : 'Next'} ${says}`}
          onClick={() => {
            show(stepped(look, by));
          }}
        >
          {ico('chev')}
        </button>
      ))}
      <h2 class="cal-says" data-says="">
        {lookSaid(look, starts)}
      </h2>
      <span class="sp" />
      <TabStrip label="What shows" class="cal-views" inline>
        {VIEWS.map(view => (
          <Tab
            key={view}
            on={look.view === view}
            data-view={view}
            choose={() => {
              show({ view });
            }}
          >
            {VIEW_NAMES[view]}
          </Tab>
        ))}
      </TabStrip>
      <Search value={words} find={search} label="Search the entries" />
    </div>
  );
};

export const Calendar = (shown: CalendarShown): VNode => {
  const state = useCalendar(shown);
  const gestures = gesturesOf(shown, state);
  const of: Drawing = { shown, state, gestures };
  const { doc, look, words, entries, found, shared, room } = state;
  if (!doc) {
    return <Waiting />;
  }
  const drawn = new Set(look.view === 'year' ? [] : found.map(one => one.entry.id));
  const all = `${doc.entries.length} ${doc.entries.length === 1 ? 'entry' : 'entries'}`;
  return (
    <div class="tool" ref={keyScope(gestures.keys)}>
      <Bar of={of} />
      <StatusNote>{words.trim() ? `${entries.length} of ${all}` : all}</StatusNote>
      <div class="tbody cal-body">
        <div
          class={`cal-room${shown.locked ? ' locked' : ''}`}
          ref={room}
          role={SURFACE}
          tabIndex={-1}
          onPointerDown={gestures.ground}
          onDblClick={gestures.twice}
          onContextMenu={gestures.menu}
        >
          {look.view === 'year' ? (
            <YearView of={of} />
          ) : look.view === 'month' ? (
            <MonthView of={of} />
          ) : (
            <HoursView of={of} />
          )}
          {/* what is not in view, for a link that leads to it (use-calendar.ts) */}
          <div hidden>
            {doc.entries.map(entry => (drawn.has(entry.id) ? null : <i key={entry.id} data-item={entry.id} />))}
          </div>
        </div>
        {words.trim() ? <Found of={of} /> : ''}
        {shared ? <PresenceRow presence={shared} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Calendar });
