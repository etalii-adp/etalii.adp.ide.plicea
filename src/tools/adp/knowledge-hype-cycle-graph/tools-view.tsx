/* What the diagram of a Gartner hype cycle graph looks like: each trend as a banner over time, in a segment for each
   phase it goes through, with its name before it; a trigger as a dot at its moment; a bent arrow from what influences
   a trend to the peak of that trend; and the years on a ruler that stays at the bottom. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import type { DeepReadonly, Point } from '../../../ide/types';
import { drag, isMonth, monthName, monthOf, monthText, type Shown } from '../../../ide/tools/shared';
import { Arrow, Leads, Nothing, Ruler, ToolBar } from '../../../ide/tools/shared.tsx';
import type { HypeGraphDocument } from './tools-document';

type Trend = HypeGraphDocument['trends'][number];
type Trigger = HypeGraphDocument['triggers'][number];

/* how wide a month is, and how wide in a graph of many years; how high a row and a banner in it; the room for the
   names before the first banner; the margin around the plane */
const GRID = { month: 5, narrow: 4, row: 44, banner: 24, names: 190, margin: 18 } as const;
/* the phases a trend goes through after its peak, each with its colour */
export const PHASES = [
  ['Peak', 'yellow'],
  ['Trough', 'muted'],
  ['Slope', 'orange'],
  ['Plateau', 'green'],
] as const;

/* One phase of a trend as it is drawn: from which month up to which. */
interface Phase {
  name: string;
  colour: string;
  from: number;
  to: number;
}
/* The phases a trend shows: as many as it says, from the peak on. A phase ends where the trend says it does, and the
   phases are equally long where it does not. */
export function phasesOf(trend: DeepReadonly<Trend>): Phase[] {
  const start = monthOf(trend.start);
  const stop = Math.max(start, monthOf(trend.stop)) + 1;
  const count = Math.min(4, Math.max(1, Math.round(trend.phases) || 1));
  const ends = [trend.peakEnd, trend.troughEnd, trend.slopeEnd];
  let from = start;
  return Array.from({ length: count }, (_, i) => {
    const given = ends[i];
    const even = start + ((stop - start) * (i + 1)) / count;
    const to =
      i === count - 1 ? stop : Math.min(stop, Math.max(from, given && isMonth(given) ? monthOf(given) + 1 : even));
    const phase = { name: PHASES[i][0], colour: PHASES[i][1], from, to };
    from = to;
    return phase;
  });
}

/* A graph as it is laid out: the January it begins with, how many months it shows, and how wide each of them is. */
function laidOut(doc: DeepReadonly<HypeGraphDocument>) {
  const times = [
    ...doc.trends.flatMap(trend => [monthOf(trend.start), monthOf(trend.stop)]),
    ...doc.triggers.map(trigger => monthOf(trigger.at)),
  ];
  const first = Math.floor(Math.min(...times) / 12) * 12;
  const count = (Math.floor(Math.max(...times) / 12) + 1) * 12 - first;
  const wide = count > 360 ? GRID.narrow : GRID.month;
  const rows = Math.max(...doc.trends.map(trend => trend.row), ...doc.triggers.map(trigger => trigger.row)) + 1;
  return { first, count, wide, rows };
}
/* the month and the row at a point of the plane */
export const placeAt = (doc: DeepReadonly<HypeGraphDocument>, at: Point): { month: number; row: number } => {
  const { first, wide } = laidOut(doc);
  return {
    month: first + Math.floor((at.x - GRID.names) / wide),
    row: Math.max(0, Math.floor((at.y - GRID.margin) / GRID.row)),
  };
};
/* moves a trend so many months and so many rows, with where its phases end */
export function moveTrend(trend: Trend, months: number, rows: number): void {
  const moved = (month: string): string => monthText(monthOf(month) + months);
  trend.start = moved(trend.start);
  trend.stop = moved(trend.stop);
  if (trend.peakEnd) trend.peakEnd = moved(trend.peakEnd);
  if (trend.troughEnd) trend.troughEnd = moved(trend.troughEnd);
  if (trend.slopeEnd) trend.slopeEnd = moved(trend.slopeEnd);
  trend.row = Math.max(0, trend.row + rows);
}
export function moveTrigger(trigger: Trigger, months: number, rows: number): void {
  trigger.at = monthText(monthOf(trigger.at) + months);
  trigger.row = Math.max(0, trigger.row + rows);
}

/* an arrow that leaves and arrives straight up or down */
const bent = (x1: number, y1: number, x2: number, y2: number): string =>
  `M${x1.toFixed(1)} ${y1}C${x1.toFixed(1)} ${(y1 + y2) / 2} ${x2.toFixed(1)} ${(y1 + y2) / 2} ${x2.toFixed(1)} ${y2}`;

export const HypeGraph = ({
  item,
  doc,
  picked,
  pick,
  named,
  open,
  locked,
  change,
}: Shown<HypeGraphDocument>): VNode => {
  /* the tags the trends are filtered by, and whether a trend needs all of them or any */
  const [chosen, choose] = useState<readonly string[]>([]);
  const [all, setAll] = useState(false);
  if (!doc || !(doc.trends.length + doc.triggers.length))
    return <Nothing item={item} says="This hype cycle graph has no trends yet. The Toolbox adds one." />;
  const { first, count, wide, rows } = laidOut(doc);
  const x = (month: number): number => GRID.names + (month - first) * wide;
  const y = (row: number): number => GRID.margin + row * GRID.row + (GRID.row - GRID.banner) / 2;
  const width = GRID.names + count * wide + GRID.margin;
  const height = GRID.margin * 2 + rows * GRID.row;
  const years = Array.from({ length: count / 12 }, (_, i) => first + i * 12);
  const tags = [...new Set(doc.trends.flatMap(trend => trend.tags ?? []))].sort();
  const picks = chosen.filter(tag => tags.includes(tag));
  const shows = (trend: DeepReadonly<Trend>): boolean =>
    !picks.length || picks[all ? 'every' : 'some'](tag => !!trend.tags?.includes(tag));
  const phases = doc.trends.map(phasesOf);
  /* a banner, a dot and the name beside either are dragged to another time and another row */
  const moves =
    (element: string, row: number, by: (doc: HypeGraphDocument, months: number, rows: number) => void) =>
    (event: PointerEvent): void => {
      if (locked) return;
      const to = (dx: number, dy: number): [months: number, rows: number] => [
        Math.round(dx / wide),
        Math.max(-row, Math.round(dy / GRID.row)),
      ];
      drag(
        event,
        (dx, dy) => void change(doc => by(doc, ...to(dx, dy)), element),
        (dx, dy) => [to(dx, dy)[0] * wide, to(dx, dy)[1] * GRID.row],
      );
    };
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${doc.trends.length} trends, ${doc.triggers.length} triggers, ${doc.influences.length} influences · ${first / 12} to ${(first + count) / 12 - 1}`}</span>
        <span class="sp"></span>
        <span class="km-legend hide-s">
          {PHASES.map(([name, colour]) => (
            <span>
              <i class={'sq c-' + colour}></i>
              {name}
            </span>
          ))}
        </span>
      </ToolBar>
      {tags.length ? (
        <div class="tb km-tags">
          <span>Filter by tags</span>
          <span class="seg">
            <button class={all ? '' : 'on'} data-tags="any" onClick={() => setAll(false)}>
              Any
            </button>
            <button class={all ? 'on' : ''} data-tags="all" onClick={() => setAll(true)}>
              All
            </button>
          </span>
          {tags.map(tag => (
            <button
              key={tag}
              class={'pill' + (picks.includes(tag) ? ' on' : '')}
              data-tag={tag}
              aria-pressed={picks.includes(tag)}
              onClick={() => choose(picks.includes(tag) ? picks.filter(other => other !== tag) : [...picks, tag])}
            >
              {tag}
            </button>
          ))}
        </div>
      ) : (
        ''
      )}
      <div class="tbody">
        <div class="surf km-ruled">
          <div class="dg km-graph" style={`width:${width}px;min-height:${height}px`}>
            <svg>
              <Arrow />
              {years.map(year => (
                <line key={year} class="y" x1={x(year)} x2={x(year)} y1={0} y2="100%" />
              ))}
              {doc.influences.map((influence, i) => {
                const to = doc.trends[influence.to];
                const from = influence.trend === undefined ? undefined : doc.trends[influence.trend];
                const trigger = influence.trigger === undefined ? undefined : doc.triggers[influence.trigger];
                if (!to || !shows(to) || !(from ? shows(from) : trigger)) return '';
                /* it leaves the last phase of a trend, or the dot of a trigger, and arrives at the peak */
                const last = from ? phasesOf(from).at(-1)! : undefined;
                const row = from ? from.row : trigger!.row;
                const down = to.row >= row;
                const peak = phases[influence.to][0];
                return (
                  <path
                    key={i}
                    marker-end="url(#ar)"
                    d={bent(
                      last ? x((last.from + last.to) / 2) : x(monthOf(trigger!.at)),
                      last ? y(row) + (down ? GRID.banner + 1 : -1) : y(row) + GRID.banner / 2 + (down ? 8 : -8),
                      x((peak.from + peak.to) / 2),
                      y(to.row) + (down ? -4 : GRID.banner + 4),
                    )}
                  />
                );
              })}
            </svg>
            {doc.trends.map((trend, i) =>
              shows(trend) ? (
                <div
                  key={'t' + i}
                  class="kx km-trendbar"
                  style={`left:${x(monthOf(trend.start))}px;top:${y(trend.row)}px;height:${GRID.banner}px`}
                  onPointerDown={moves(`t.${i}`, trend.row, (doc, months, rows) =>
                    moveTrend(doc.trends[i], months, rows),
                  )}
                >
                  <span class="km-before">{trend.name}</span>
                  <button
                    class={'km-banner' + (picked === `t.${i}` ? ' on' : '')}
                    data-el={`t.${i}`}
                    title={`${trend.name}: ${monthName(trend.start)} to ${monthName(trend.stop)}${trend.description ? `\n${trend.description}` : ''}`}
                    aria-label={trend.name}
                    onClick={() => pick(`t.${i}`)}
                  >
                    {phases[i].map(phase => (
                      <i
                        class={'c-' + phase.colour}
                        data-phase={phase.name}
                        style={`width:${((phase.to - phase.from) * wide).toFixed(1)}px`}
                      ></i>
                    ))}
                  </button>
                  <Leads to={named(trend.link)} open={open} short />
                </div>
              ) : (
                ''
              ),
            )}
            {doc.triggers.map((trigger, i) => (
              <div
                key={'g' + i}
                class="kx km-trigger"
                style={`left:${x(monthOf(trigger.at))}px;top:${y(trigger.row)}px;height:${GRID.banner}px`}
                onPointerDown={moves(`g.${i}`, trigger.row, (doc, months, rows) =>
                  moveTrigger(doc.triggers[i], months, rows),
                )}
              >
                <button
                  class={'kn' + (picked === `g.${i}` ? ' on' : '')}
                  data-el={`g.${i}`}
                  onClick={() => pick(`g.${i}`)}
                >
                  <span>{`${trigger.name} · ${monthName(trigger.at)}`}</span>
                </button>
                <i class="km-dot c-purple"></i>
                <Leads to={named(trigger.link)} open={open} short />
              </div>
            ))}
          </div>
          <Ruler first={first} count={count} at={x} width={width} />
        </div>
      </div>
    </div>
  );
};
