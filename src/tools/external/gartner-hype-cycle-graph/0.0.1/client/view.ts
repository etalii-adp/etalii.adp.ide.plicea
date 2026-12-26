import type { ToolHost, Item } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { HypeGraphTrend } from '../document';
import {
  type Shown,
  choice,
  placesOf,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  type PropField,
  type PropGroup,
  type Sheets,
  toolBy,
  type Tool,
  type Point,
  useLive,
  selectingOf,
} from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { HypeGraphDocument } from '../document';
import { useState } from 'preact/hooks';
import { without } from './operations';
import { isMonth, monthName, monthOf, monthText } from './months';
import { textOrder } from '../../../../../core/platform/order';

export type Trend = HypeGraphDocument['trends'][number];

/* where each of the first three phases of a trend ends */
const ENDS = ['peakEnd', 'troughEnd', 'slopeEnd'] as const;

/* how many years a trend that is added lasts */
const YEARS = 6;

/* the trends that something influences, as rows of the Properties: which, and how that is changed */
const influences = (
  doc: DeepReadonly<HypeGraphDocument>,
  from: 'trend' | 'trigger',
  at: number,
  { change, locked }: Sheets<HypeGraphDocument>,
): PropGroup => {
  const to = doc.influences.filter(influence => influence[from] === at).map(influence => influence.to);
  const by = doc.influences.filter(influence => from === 'trend' && influence.to === at);
  const named = (list: readonly number[]): Choice[] =>
    list.filter(other => doc.trends[other]).map(other => [String(other), doc.trends[other].name]);
  const others = doc.trends.map((_, other) => other).filter(other => !(from === 'trend' && other === at));
  return [
    'Influences',
    [
      [
        'Influences',
        {
          many: named(to),
          options: named(others.filter(other => !to.includes(other))),
          add: other =>
            void change(
              doc =>
                void doc.influences.push(
                  from === 'trend' ? { trend: at, to: Number(other) } : { trigger: at, to: Number(other) },
                ),
            ),
          remove: other =>
            void change(doc => {
              doc.influences = doc.influences.filter(
                influence => !(influence[from] === at && influence.to === Number(other)),
              );
            }),
          lock: locked,
        },
      ],
      ...(from === 'trend'
        ? [
            [
              'Influenced by',
              by
                .map(influence =>
                  influence.trend === undefined
                    ? doc.triggers[influence.trigger ?? -1]?.name
                    : doc.trends[influence.trend]?.name,
                )
                .filter(Boolean)
                .join(', ') || 'Nothing',
            ] as [string, string],
          ]
        : []),
    ],
  ];
};

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ HypeGraph }: { HypeGraph: (props: Shown<HypeGraphDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<HypeGraphDocument>({
      View: HypeGraph,
      empty: () => ({ trends: [], triggers: [], influences: [] }),
      /* several can be selected: every trend and trigger by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => [...doc.trends.map((_, at) => `t.${at}`), ...doc.triggers.map((_, at) => `g.${at}`)],
        remove: (doc, elements) => {
          for (const at of placesOf(elements, 't.')) {
            doc.trends.splice(at, 1);
            doc.influences = without(doc.influences, 'trend', at);
          }
          for (const at of placesOf(elements, 'g.')) {
            doc.triggers.splice(at, 1);
            doc.influences = without(doc.influences, 'trigger', at);
          }
        },
      },
      offers: [
        {
          title: 'Hype cycle',
          entries: [
            { id: 'trend', label: 'Trend', icon: 'hypegraph', colour: 'orange' },
            { id: 'trigger', label: 'Trigger', colour: 'purple', icon: 'zap' },
          ],
        },
      ],
      /* What is dropped goes to the month and the row it was dropped at; otherwise it goes under everything, where the
     graph begins, and a first one begins this year. */
      add: (doc, { entry, at }) => {
        const all = [...doc.trends, ...doc.triggers];
        const place = at
          ? placeAt(doc, at)
          : all.length
            ? {
                month: Math.min(
                  ...doc.trends.map(trend => monthOf(trend.start)),
                  ...doc.triggers.map(trigger => monthOf(trigger.at)),
                ),
                row: Math.max(...all.map(one => one.row)) + 1,
              }
            : { month: new Date().getFullYear() * 12, row: 0 };
        if (entry === 'trigger') {
          return `g.${doc.triggers.push({ name: 'New trigger', at: monthText(place.month), row: place.row }) - 1}`;
        }
        return `t.${
          doc.trends.push({
            name: 'New trend',
            start: monthText(place.month),
            stop: monthText(place.month + YEARS * 12 - 1),
            row: place.row,
            phases: 4,
          }) - 1
        }`;
      },
      sheet: (doc, element, sheets) => {
        const [what, place] = element.split('.');
        const at = Number(place);
        const { change, locked } = sheets;
        if (what === 'g') {
          const trigger = doc.triggers[at];
          return trigger
            ? {
                icon: 'zap',
                title: trigger.name,
                subtitle: `Trigger · ${monthName(trigger.at)}`,
                groups: [
                  [
                    'Identity',
                    [
                      [
                        'Name',
                        typed(
                          trigger.name,
                          name => void change(doc => void (doc.triggers[at].name = name || 'Trigger')),
                          locked,
                        ),
                      ],
                      ['In', sheets.item.name],
                    ],
                  ],
                  [
                    'Time',
                    [
                      [
                        'At',
                        typed(
                          trigger.at,
                          value =>
                            void change(doc => {
                              if (isMonth(value)) {
                                doc.triggers[at].at = value;
                              }
                            }),
                          locked,
                        ),
                      ],
                    ],
                  ],
                  influences(doc, 'trigger', at, sheets),
                  host.properties.leads(trigger.link, sheets, (doc, link) => void (doc.triggers[at].link = link)),
                  removes(
                    'trigger',
                    () =>
                      void change(doc => {
                        doc.triggers.splice(at, 1);
                        doc.influences = without(doc.influences, 'trigger', at);
                      }, ''),
                    locked,
                  ),
                ],
              }
            : null;
        }
        const trend = doc.trends[at];
        if (!trend) {
          return null;
        }
        const set = (by: (trend: Trend) => void): void =>
          void change(doc => {
            by(doc.trends[at]);
          });
        /* a month that is typed is taken when it is one */
        const month = (value: string, by: (trend: Trend, month: string) => void): void => {
          set(trend => {
            if (isMonth(value)) {
              by(trend, value);
            }
          });
        };
        const shown = phasesOf(trend);
        return {
          icon: 'hypegraph',
          title: trend.name,
          subtitle: `Trend · ${shown.map(phase => phase.name).join(', ')}`,
          groups: [
            [
              'Identity',
              [
                [
                  'Name',
                  typed(
                    trend.name,
                    name => {
                      set(trend => void (trend.name = name || 'Trend'));
                    },
                    locked,
                  ),
                ],
                [
                  'Description',
                  typed(
                    trend.description ?? '',
                    text => {
                      set(trend => void (trend.description = text || undefined));
                    },
                    locked,
                    true,
                  ),
                ],
                [
                  'Tags',
                  typed(
                    (trend.tags ?? []).join(', '),
                    text => {
                      set(trend => {
                        const tags = [
                          ...new Set(
                            text
                              .split(',')
                              .map(tag => tag.trim())
                              .filter(Boolean),
                          ),
                        ];
                        trend.tags = tags.length ? tags : undefined;
                      });
                    },
                    locked,
                  ),
                ],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Time',
              [
                [
                  'Start',
                  typed(
                    trend.start,
                    value => {
                      month(value, (trend, start) => {
                        trend.start = start;
                        if (monthOf(trend.stop) < monthOf(start)) {
                          trend.stop = start;
                        }
                      });
                    },
                    locked,
                  ),
                ],
                [
                  'Stop',
                  typed(
                    trend.stop,
                    value => {
                      month(
                        value,
                        (trend, stop) => void (trend.stop = monthOf(stop) < monthOf(trend.start) ? trend.start : stop),
                      );
                    },
                    locked,
                  ),
                ],
              ],
            ],
            [
              'Phases',
              [
                [
                  'Phases',
                  choice(
                    String(shown.length),
                    PHASES.map((_, i): Choice => [
                      String(i + 1),
                      PHASES.slice(0, i + 1)
                        .map(([name]) => name)
                        .join(', '),
                    ]),
                    count => {
                      set(trend => void (trend.phases = Number(count)));
                    },
                    locked,
                  ),
                ],
                /* where each phase but the last one ends; left empty, the phases are equally long */
                ...shown.slice(0, -1).map((phase, i): [string, PropField] => [
                  `${phase.name} ends`,
                  typed(
                    trend[ENDS[i]] ?? '',
                    value => {
                      set(trend => {
                        if (!value) {
                          trend[ENDS[i]] = undefined;
                        } else if (isMonth(value)) {
                          trend[ENDS[i]] = value;
                        }
                      });
                    },
                    locked,
                  ),
                ]),
                [
                  'Each until',
                  shown.map(phase => `${phase.name} to ${monthName(Math.ceil(phase.to) - 1)}`).join(' · '),
                ],
              ],
            ],
            influences(doc, 'trend', at, sheets),
            host.properties.leads(trend.link, sheets, (doc, link) => void (doc.trends[at].link = link)),
            removes(
              'trend',
              () =>
                void change(doc => {
                  doc.trends.splice(at, 1);
                  doc.influences = without(doc.influences, 'trend', at);
                }, ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

type Trigger = HypeGraphDocument['triggers'][number];

/* how wide a month is, and how wide in a graph of many years; how high a row and a banner in it; the room for the
   names before the first banner; the margin around the plane */
export const GRID = { month: 5, narrow: 4, row: 44, banner: 24, names: 190, margin: 18 } as const;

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
export function laidOut(doc: DeepReadonly<HypeGraphDocument>): {
  first: number;
  count: number;
  wide: 4 | 5;
  rows: number;
} {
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
          what === 't' ? moveTrend(doc.trends[at], ...to(dx, dy)) : moveTrigger(doc.triggers[at], ...to(dx, dy));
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
