/* What the diagram of a timeline looks like: the months across, a lane for each line of work with its periods as bars,
   and the moments as flags over all of them. */
import type { VNode } from 'preact';
import { ico } from '../../common/icons.tsx';
import type { DeepReadonly, TimelineDocument } from '../types';
import type { Shown } from './shared';
import { Leads, Nothing, ToolBar } from './shared.tsx';

/* how wide a month is, how wide the names of the lanes, how high a bar with the room under it, and how high the rows
   of the months and of the moments */
const GRID = { month: 68, narrow: 52, names: 100, bar: 30, months: 26, moments: 50, margin: 16 } as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* a month as a number that goes up by one every month, and back */
const monthOf = (text: string): number => {
  const [year, month] = text.split('-').map(Number);
  return (year || 0) * 12 + (month || 1) - 1;
};
/* a month as people write it; a January says its year as well, and so does one that is asked to */
export const monthName = (text: string | number, full = false): string => {
  const month = typeof text === 'number' ? text : monthOf(text);
  const name = MONTHS[((month % 12) + 12) % 12];
  return full || month % 12 === 0 ? `${name} ${Math.floor(month / 12)}` : name;
};

/* the rows the periods of a lane go in, so that two that overlap are under each other */
function rowsOf(periods: DeepReadonly<TimelineDocument['lanes'][number]['periods']>): number[] {
  const ends: number[] = [];
  return periods.map(period => {
    let row = ends.findIndex(end => end < monthOf(period.from));
    if (row < 0) row = ends.length;
    ends[row] = monthOf(period.to);
    return row;
  });
}

export const Timeline = ({ item, doc, picked, pick, named, open }: Shown<TimelineDocument>): VNode => {
  const lanes = doc?.lanes ?? [];
  const moments = doc?.moments ?? [];
  const times = [
    ...lanes.flatMap(lane => lane.periods.flatMap(period => [monthOf(period.from), monthOf(period.to)])),
    ...moments.map(moment => monthOf(moment.at)),
  ];
  if (!times.length) return <Nothing item={item} says="This timeline has no periods or moments yet." />;
  const first = Math.min(...times);
  const count = Math.max(...times) - first + 1;
  const months = Array.from({ length: count }, (_, i) => first + i);
  /* a timeline of many months gives each of them less room */
  const wide = count > 9 ? GRID.narrow : GRID.month;
  const x = (month: number): number => GRID.names + (month - first) * wide;
  const rows = lanes.map(lane => rowsOf(lane.periods));
  const heights = rows.map(row => (Math.max(0, ...row) + 1) * GRID.bar + 14);
  const top = GRID.months + GRID.moments;
  const tops = heights.map((_, i) => top + heights.slice(0, i).reduce((sum, height) => sum + height, 0));
  const height = top + heights.reduce((sum, one) => sum + one, 0);
  const width = GRID.names + count * wide;
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${lanes.reduce((sum, lane) => sum + lane.periods.length, 0)} periods in ${lanes.length} lanes, ${moments.length} moments · ${monthName(first, true)} to ${monthName(first + count - 1, true)}`}</span>
      </ToolBar>
      <div class="tbody">
        <div class="surf" style="display:flex">
          <div class="dg km-time" style={`width:${width}px;height:${height}px;flex:none;margin:${GRID.margin}px`}>
            <svg>
              {months.map(month => (
                <line
                  key={month}
                  class={month % 12 ? 'm' : 'y'}
                  x1={x(month)}
                  x2={x(month)}
                  y1={GRID.months}
                  y2={height}
                />
              ))}
              {tops.map(at => (
                <line key={at} class="l" x1={0} x2={width} y1={at} y2={at} />
              ))}
              <line class="l" x1={0} x2={width} y1={height} y2={height} />
              {moments.map((moment, i) => (
                <line
                  key={i}
                  class="at"
                  x1={x(monthOf(moment.at))}
                  x2={x(monthOf(moment.at))}
                  y1={GRID.months + 10 + (i % 2) * 20}
                  y2={height}
                />
              ))}
            </svg>
            {months.map(month => (
              <span key={month} class="km-month" style={`left:${x(month)}px;width:${wide}px`}>
                {/* a January is where its year begins, and says the year */}
                {month % 12 === 0 ? <b>{Math.floor(month / 12)}</b> : monthName(month)}
              </span>
            ))}
            {moments.map((moment, i) => (
              <div
                key={'m' + i}
                class="kx km-moment"
                style={`left:${x(monthOf(moment.at)) - 8}px;top:${GRID.months + 2 + (i % 2) * 20}px`}
              >
                <button
                  class={'kn' + (picked === `m.${i}` ? ' on' : '')}
                  data-el={`m.${i}`}
                  onClick={() => pick(`m.${i}`)}
                >
                  {ico('flag', 'c-orange')}
                  <span>{moment.name}</span>
                </button>
                <Leads to={named(moment.link)} open={open} short />
              </div>
            ))}
            {lanes.map((lane, l) => (
              <>
                <b
                  key={'l' + l}
                  class="km-lane"
                  style={`top:${tops[l]}px;height:${heights[l]}px;width:${GRID.names}px`}
                >
                  {lane.name}
                </b>
                {lane.periods.map((period, p) => (
                  <div
                    key={`p${l}.${p}`}
                    class={'kx km-period c-' + (period.colour || 'blue')}
                    style={`left:${x(monthOf(period.from)) + 2}px;top:${tops[l] + 8 + rows[l][p] * GRID.bar}px;width:${(monthOf(period.to) - monthOf(period.from) + 1) * wide - 4}px`}
                  >
                    <button
                      class={'kn' + (picked === `p.${l}.${p}` ? ' on' : '')}
                      data-el={`p.${l}.${p}`}
                      title={`${period.name}: ${monthName(period.from, true)} to ${monthName(period.to, true)}`}
                      onClick={() => pick(`p.${l}.${p}`)}
                    >
                      <span>{period.name}</span>
                    </button>
                    <Leads to={named(period.link)} open={open} short />
                  </div>
                ))}
              </>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
