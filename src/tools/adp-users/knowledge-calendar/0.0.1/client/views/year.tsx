/* A year of a calendar: its months, with a mark in the colour of what is there under every day that holds something. A
   day opens the day, and the name of a month the month. */
import type { VNode } from 'preact';
import { MONTHS, WEEKDAYS, daySaid, dayOf, daysIn, partsOf, weekOf, weekdayOf } from '../../disk/days';
import type { Drawing } from '../drawing';
import { marksOf } from './marks';
import { MARKS } from './measures';

export const YearView = ({ of }: { of: Drawing }): VNode => {
  const { state } = of;
  const { look, starts, now, show } = state;
  const { year } = partsOf(look.day);
  const marks = marksOf(of);
  return (
    <div class="cal-year">
      {MONTHS.map((name, month) => {
        const first = dayOf(year, month, 1);
        const lead = first - weekOf(first, starts);
        return (
          <section class="cal-small" key={name} aria-label={`${name} ${year}`}>
            <button
              type="button"
              class="cal-small-name"
              onClick={() => {
                show({ view: 'month', day: first });
              }}
            >
              {name}
            </button>
            <div class="cal-small-days">
              {WEEKDAYS.map((_, at) => (
                <span key={at} class="cal-letter">
                  {(WEEKDAYS[(at + starts) % 7] ?? '').slice(0, 1)}
                </span>
              ))}
              {Array.from({ length: daysIn(year, month) }, (_, at) => {
                const day = first + at;
                const held = marks.get(day) ?? [];
                const says = `${daySaid(day)}${held.length ? `, ${held.length} ${held.length === 1 ? 'entry' : 'entries'}` : ''}`;
                return (
                  <button
                    type="button"
                    key={day}
                    class={`cal-small-day${day === now.day ? ' today' : ''}${weekdayOf(day) > 4 ? ' free' : ''}`}
                    style={at ? undefined : `grid-column:${lead + 1}`}
                    title={says}
                    aria-label={says}
                    data-day={day}
                    data-count={held.length}
                    onClick={() => {
                      show({ view: 'day', day });
                    }}
                  >
                    {at + 1}
                    <span class="cal-marks">
                      {held.slice(0, MARKS).map((colour, mark) => (
                        <i key={mark} style={`--c:${colour}`} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
