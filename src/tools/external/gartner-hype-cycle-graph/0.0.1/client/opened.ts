import type { HypeGraphDocument, HypeGraphTrend } from '../document';
import { type Phase, type Trend, phasesOf } from './influences';
import { monthOf, monthText } from '../format/months';
import {
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type NamedControls,
  type PlaneBox,
  type Shown,
  namedControls,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import { type Dispatch, type StateUpdater, useState } from 'preact/hooks';
import { GRID, laidOut, removeElements } from './view-with';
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

/** What a hype cycle graph is drawn with. */
export interface DrawnHypeGraph {
  readonly diagram: Diagram<HypeGraphDocument>;
  readonly controls: NamedControls;
  /* where a trend or a trigger that another person marked shows, by its id */
  readonly boxOf: (id: string) => PlaneBox | undefined;
  readonly laid: LaidGraph;
  /* the tags the trends have, those they are filtered by, and whether a trend needs all of them or any */
  readonly tags: readonly string[];
  readonly picks: readonly string[];
  readonly choose: Dispatch<StateUpdater<readonly string[]>>;
  readonly all: boolean;
  readonly setAll: Dispatch<StateUpdater<boolean>>;
  readonly shows: (trend: DeepReadonly<HypeGraphTrend>) => boolean;
}

/** Where everything of a graph is on its plane. */
interface LaidGraph {
  /* the first month, how many there are and how wide each is */
  readonly first: number;
  readonly count: number;
  readonly wide: number;
  readonly x: (month: number) => number;
  readonly y: (row: number) => number;
  readonly width: number;
  readonly height: number;
  readonly phases: readonly Phase[][];
}

const placedOn = (doc: DeepReadonly<HypeGraphDocument>): LaidGraph => {
  const { first, count, wide, rows } = laidOut(doc);
  return {
    first,
    count,
    wide,
    x: month => GRID.names + (month - first) * wide,
    y: row => GRID.margin + row * GRID.row + (GRID.row - GRID.banner) / 2,
    width: GRID.names + count * wide + GRID.margin,
    height: GRID.margin * 2 + rows * GRID.row,
    phases: doc.trends.map(phasesOf),
  };
};

const EMPTY: HypeGraphDocument = { trends: [], triggers: [], influences: [] };

/* the trend or the trigger that the canvas calls so */
const elementOf = <T extends DeepReadonly<HypeGraphDocument>>(
  doc: T,
  element: string,
): T['trends'][number] | T['triggers'][number] | undefined =>
  (element.startsWith('g.') ? doc.triggers : doc.trends)[Number(element.slice(2))];

/* what the others know a trend or a trigger by: its id, or its name where it has none (follow.ts) */
const keyOf = (one: { readonly id?: string; readonly name: string } | undefined): string | undefined =>
  one && (one.id ?? one.name);

/** What the page of a hype cycle graph keeps, and what its events do. */
export function useHypeGraph(shown: Shown<HypeGraphDocument> & DiagramShown<HypeGraphDocument>): DrawnHypeGraph {
  /* the tags the trends are filtered by, and whether a trend needs all of them or any */
  const [chosen, choose] = useState<readonly string[]>([]);
  const [all, setAll] = useState(false);
  /* A banner, a dot and the name beside either are dragged to another time and another row, a month and a row at a time,
     and what is selected with it goes as far. */
  const diagram = useDiagram<HypeGraphDocument>(shown, {
    name: 'The hype cycle graph',
    field: '.km-edit',
    mover: (element, doc) => {
      const row = doc ? elementOf(doc, element)?.row : undefined;
      if (!doc || row === undefined) {
        return undefined;
      }
      const { wide } = laidOut(doc);
      const to = (dx: number, dy: number): [months: number, rows: number] => [
        Math.round(dx / wide),
        Math.max(-row, Math.round(dy / GRID.row)),
      ];
      const at = Number(element.slice(2));
      return {
        within: (dx, dy) => [to(dx, dy)[0] * wide, to(dx, dy)[1] * GRID.row],
        by: (doc, dx, dy) => {
          element.startsWith('t.')
            ? moveTrend(nth(doc.trends, at), ...to(dx, dy))
            : moveTrigger(nth(doc.triggers, at), ...to(dx, dy));
        },
      };
    },
    idOf: (doc, element) => keyOf(elementOf(doc, element)),
  });
  const controls = namedControls(shown, diagram, {
    nameOf: (doc, element) => elementOf(doc, element)?.name,
    setName: (doc, element, name) => {
      const named = elementOf(doc, element);
      if (named) {
        named.name = name;
      }
    },
    remove: removeElements,
    linkKey: (doc, element) => elementOf(doc, element)?.id ?? `@${element}`,
  });
  const doc = diagram.doc ?? EMPTY;
  const laid = placedOn(doc);
  const tags = [...new Set(doc.trends.flatMap(trend => trend.tags ?? []))].sort(textOrder);
  const picks = chosen.filter(tag => tags.includes(tag));
  const boxOf = (id: string): PlaneBox | undefined => {
    const trend = doc.trends.find(one => keyOf(one) === id);
    if (trend) {
      const from = laid.x(monthOf(trend.start));
      return { x: from, y: laid.y(trend.row), width: laid.x(monthOf(trend.stop) + 1) - from, height: GRID.banner };
    }
    const trigger = doc.triggers.find(one => keyOf(one) === id);
    return trigger && { x: laid.x(monthOf(trigger.at)) - 9, y: laid.y(trigger.row), width: 18, height: GRID.banner };
  };
  return {
    diagram,
    controls,
    boxOf,
    laid,
    tags,
    picks,
    choose,
    all,
    setAll,
    shows: trend => !picks.length || picks[all ? 'every' : 'some'](tag => !!trend.tags?.includes(tag)),
  };
}
