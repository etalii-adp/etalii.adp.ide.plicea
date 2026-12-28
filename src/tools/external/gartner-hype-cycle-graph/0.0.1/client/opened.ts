import type { HypeGraphDocument, HypeGraphTrend } from '../document';
import { type Phase, type Trend, phasesOf } from './influences';
import { monthOf, monthText } from './months';
import {
  type DeepReadonly,
  type Item,
  type Shown,
  type ToolHost,
  selectingOf,
  useLive,
} from '../../../../../core/client/portal/tool/kit';
import { type Dispatch, type StateUpdater, useState } from 'preact/hooks';
import { GRID, laidOut } from './view-with';
import { textOrder } from '../../../../../core/platform/texts/order';
import { nth } from '../../../../../core/platform/present';

type Trigger = HypeGraphDocument['triggers'][number];

/* moves a trend so many months and so many rows, with where its phases end */
export function moveTrend(trend: Trend, months: number, rows: number): void {
  const moved = (month: string): string => monthText(monthOf(month) + months);
  trend.start = moved(trend.start);
  trend.stop = moved(trend.stop);
  if (trend.peakEnd) {
    trend.peakEnd = moved(trend.peakEnd);
  }
  if (trend.troughEnd) {
    trend.troughEnd = moved(trend.troughEnd);
  }
  if (trend.slopeEnd) {
    trend.slopeEnd = moved(trend.slopeEnd);
  }
  trend.row = Math.max(0, trend.row + rows);
}

/* Moves a trigger on the hype cycle by months and rows. */
export function moveTrigger(trigger: Trigger, months: number, rows: number): void {
  trigger.at = monthText(monthOf(trigger.at) + months);
  trigger.row = Math.max(0, trigger.row + rows);
}

/* an arrow that leaves and arrives straight up or down */
export const bent = (x1: number, y1: number, x2: number, y2: number): string =>
  `M${x1.toFixed(1)} ${y1}C${x1.toFixed(1)} ${(y1 + y2) / 2} ${x2.toFixed(1)} ${(y1 + y2) / 2} ${x2.toFixed(1)} ${y2}`;

/* what HypeGraph is drawn with (useHypeGraph) */
export type DrawnHypeGraph =
  | {
      stop: 0;
      up: (() => void) | undefined;
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      doc: DeepReadonly<HypeGraphDocument>;
      choose: Dispatch<StateUpdater<readonly string[]>>;
      all: boolean;
      setAll: Dispatch<StateUpdater<boolean>>;
      first: number;
      count: number;
      wide: 4 | 5;
      x: (month: number) => number;
      y: (row: number) => number;
      width: number;
      height: number;
      tags: string[];
      picks: string[];
      shows: (trend: DeepReadonly<HypeGraphTrend>) => boolean;
      phases: Phase[][];
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
    };

/* what HypeGraph shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useHypeGraph({
  host,
  item,
  doc: kept,
  picked,
  pick,
  named,
  open,
  locked,
  change,
  up,
}: Shown<HypeGraphDocument>): DrawnHypeGraph {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<HypeGraphDocument>(kept);
  /* the tags the trends are filtered by, and whether a trend needs all of them or any */
  const [chosen, choose] = useState<readonly string[]>([]);
  const [all, setAll] = useState(false);
  if (!doc || !(doc.trends.length + doc.triggers.length)) {
    return { stop: 0 as const, up };
  }
  const { first, count, wide, rows } = laidOut(doc);
  const x = (month: number): number => GRID.names + (month - first) * wide;
  const y = (row: number): number => GRID.margin + row * GRID.row + (GRID.row - GRID.banner) / 2;
  const width = GRID.names + count * wide + GRID.margin;
  const height = GRID.margin * 2 + rows * GRID.row;
  const tags = [...new Set(doc.trends.flatMap(trend => trend.tags ?? []))].sort(textOrder);
  const picks = chosen.filter(tag => tags.includes(tag));
  const shows = (trend: DeepReadonly<Trend>): boolean =>
    !picks.length || picks[all ? 'every' : 'some'](tag => !!trend.tags?.includes(tag));
  const phases = doc.trends.map(phasesOf);
  /* What is selected, as on every canvas: a banner, a dot and the name beside either are dragged to another time and
     another row, a month and a row at a time, and what is selected with it goes as far. */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element => {
      const [what, place] = element.split('.');
      const at = Number(place);
      const row = what === 't' ? doc.trends[at]?.row : what === 'g' ? doc.triggers[at]?.row : undefined;
      if (row === undefined) {
        return undefined;
      }
      const to = (dx: number, dy: number): [months: number, rows: number] => [
        Math.round(dx / wide),
        Math.max(-row, Math.round(dy / GRID.row)),
      ];
      return {
        within: (dx, dy) => [to(dx, dy)[0] * wide, to(dx, dy)[1] * GRID.row],
        by: (doc, dx, dy) => {
          what === 't'
            ? moveTrend(nth(doc.trends, at), ...to(dx, dy))
            : moveTrigger(nth(doc.triggers, at), ...to(dx, dy));
        },
      };
    },
    { live },
  );
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    named,
    open,
    locked,
    up,
    doc,
    choose,
    all,
    setAll,
    first,
    count,
    wide,
    x,
    y,
    width,
    height,
    tags,
    picks,
    shows,
    phases,
    selecting,
  };
}
