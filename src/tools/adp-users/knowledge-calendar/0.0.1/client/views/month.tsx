/* A month of a calendar: its weeks as rows, with what lasts over days as bars and the rest as lines of their day. What
   there is no room for is counted, and the count opens the day. */
import type { VNode } from 'preact';
import { MONTHS, WEEKDAYS, daySaid, partsOf, weekdayOf } from '../../disk/days';
import { isLong, rowOf } from '../layout';
import type { Drawing } from '../drawing';
import { EntryBox } from './entry.tsx';
import { HEAD, LINE } from './measures';
import { useHeight } from './use-height';

export const MonthView = ({ of }: { of: Drawing }): VNode => {
  const { state } = of;
  const { from, to, starts, look, now, found, renaming, show } = state;
  const [weeks, height] = useHeight();
  const rows = (to - from) / 7;
  const slots = Math.max(1, Math.floor((height / rows - HEAD) / LINE));
  const { month } = partsOf(look.day);
  return (
    <div class="cal-month">
      <div class="cal-names">
        {WEEKDAYS.map((_, at) => (
          <span key={at}>{(WEEKDAYS[(at + starts) % 7] ?? '').slice(0, 3)}</span>
        ))}
      </div>
      <div class="cal-weeks" ref={weeks}>
        {Array.from({ length: rows }, (_, week) => {
          const first = from + week * 7;
          const row = rowOf(found, first, 7, slots, renaming ?? undefined);
          return (
            <div class="cal-week" key={first}>
              {row.more.map((more, at) => {
                const day = first + at;
                const { date, month: of } = partsOf(day);
                return (
                  <div
                    key={day}
                    class={`cal-day${of === month ? '' : ' beside'}${day === now.day ? ' today' : ''}${weekdayOf(day) > 4 ? ' free' : ''}`}
                    data-day={day}
                  >
                    <button
                      type="button"
                      class="cal-date"
                      title={`Show ${daySaid(day)}`}
                      onClick={() => {
                        show({ view: 'day', day });
                      }}
                    >
                      {date === 1 ? `1 ${(MONTHS[of] ?? '').slice(0, 3)}` : date}
                    </button>
                    {more ? (
                      <button
                        type="button"
                        class="cal-more"
                        data-more={day}
                        title={`Show all of ${daySaid(day)}`}
                        onClick={() => {
                          show({ view: 'day', day });
                        }}
                      >
                        {`${more} more`}
                      </button>
                    ) : (
                      ''
                    )}
                  </div>
                );
              })}
              {row.placed.map(({ one, from: left, to: right, lane, before, after }) => (
                <EntryBox
                  key={`${one.entry.id}/${one.day}`}
                  of={of}
                  one={one}
                  look={`${isLong(one) ? 'bar' : 'line'}${before ? ' before' : ''}${after ? ' after' : ''}`}
                  style={`left:calc(${left} * 100% / 7 + 2px);width:calc(${right - left} * 100% / 7 - 5px);top:${HEAD + lane * LINE}px`}
                  on={first + left}
                  ends={!after}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
