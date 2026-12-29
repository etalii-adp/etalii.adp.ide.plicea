/* A week or a day of a calendar by its hours: entire days in a strip at the top, and the rest where their time is, beside
   each other where they overlap. A line says what time it is. */
import type { VNode } from 'preact';
import { DAY, WEEKDAYS, daySaid, partsOf, timeText, weekdayOf } from '../../disk/days';
import { blocksOf, isLong, rowOf } from '../layout';
import type { Drawing } from '../drawing';
import { EntryBox } from './entry.tsx';
import { HOUR, HOURS, LINE } from './measures';
import { useMorning } from './use-morning';

export const HoursView = ({ of }: { of: Drawing }): VNode => {
  const { state } = of;
  const { from, to, now, found, show, look, renaming } = state;
  const count = to - from;
  const days = Array.from({ length: count }, (_, at) => from + at);
  const strip = rowOf(found.filter(isLong), from, count, Infinity, renaming ?? undefined);
  const room = useMorning(of);
  return (
    <div class="cal-hours" ref={room} style={`--days:${count}`}>
      <div class="cal-head">
        <div class="cal-names">
          <span />
          {days.map(day => (
            <button
              type="button"
              key={day}
              class={`cal-dayname${day === now.day ? ' today' : ''}`}
              title={daySaid(day)}
              onClick={() => {
                show({ view: look.view === 'day' ? 'week' : 'day', day });
              }}
            >
              {(WEEKDAYS[weekdayOf(day)] ?? '').slice(0, 3)} <b>{partsOf(day).date}</b>
            </button>
          ))}
        </div>
        <div class="cal-strip" style={`height:${Math.max(1, strip.lanes) * LINE + 5}px`}>
          <span class="cal-hour">entire day</span>
          <div class="cal-over">
            {days.map(day => (
              <div key={day} class="cal-day" data-day={day} data-strip="" />
            ))}
            {strip.placed.map(({ one, from: left, to: right, lane, before, after }) => (
              <EntryBox
                key={`${one.entry.id}/${one.day}`}
                of={of}
                one={one}
                look={`bar${before ? ' before' : ''}${after ? ' after' : ''}`}
                style={`left:calc(${left} * 100% / ${count} + 2px);width:calc(${right - left} * 100% / ${count} - 5px);top:${2 + lane * LINE}px`}
                on={from + left}
                ends={!after}
              />
            ))}
          </div>
        </div>
      </div>
      <div class="cal-grid" style={`height:${24 * HOUR}px`}>
        <div class="cal-times">
          {HOURS.map(hour => (
            <span key={hour} class="cal-hour" style={`top:${hour * HOUR}px`}>
              {timeText(hour * 60)}
            </span>
          ))}
        </div>
        {days.map(day => (
          <div
            key={day}
            class={`cal-column${day === now.day ? ' today' : ''}${weekdayOf(day) > 4 ? ' free' : ''}`}
            data-day={day}
            data-hours=""
          >
            {blocksOf(found, day).map(({ one, from: top, to: bottom, column, columns }) => (
              <EntryBox
                key={`${one.entry.id}/${one.day}`}
                of={of}
                one={one}
                look={`block${bottom - top < 45 ? ' short' : ''}`}
                style={`left:calc(${column} * 100% / ${columns} + 1px);width:calc(100% / ${columns} - 4px);top:${(top / 60) * HOUR}px;height:${((bottom - top) / 60) * HOUR - 2}px`}
                on={day}
                ends={one.end <= (day + 1) * DAY}
              />
            ))}
            {day === now.day ? <i class="cal-now" style={`top:${(now.minute / 60) * HOUR}px`} /> : ''}
          </div>
        ))}
      </div>
    </div>
  );
};
