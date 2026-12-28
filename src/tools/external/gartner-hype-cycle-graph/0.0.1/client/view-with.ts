/* The canvas of the hype cycle: its items, its toolbox and its properties. */
import {
  type Choice,
  type DeepReadonly,
  type Point,
  type PropField,
  type Shown,
  type Together,
  type Tool,
  choice,
  placesOf,
  removes,
  togetherOf,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { HypeGraphDocument } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { followElements } from './follow';
import type { VNode } from 'preact';
import { without } from './operations';
import { isMonth, monthName, monthOf, monthText } from './months';
import { ENDS, PHASES, type Trend, YEARS, influences, phasesOf } from './influences';
import { nth } from '../../../../../core/platform/present';

/** Takes trends and triggers away with what they influence, from the last to the first so that the places of the
    others hold. */
export function removeElements(doc: HypeGraphDocument, elements: readonly string[]): void {
  for (const at of placesOf(elements, 't.')) {
    doc.trends.splice(at, 1);
    doc.influences = without(doc.influences, 'trend', at);
  }
  for (const at of placesOf(elements, 'g.')) {
    doc.triggers.splice(at, 1);
    doc.influences = without(doc.influences, 'trigger', at);
  }
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  HypeGraph,
}: {
  HypeGraph: (props: Shown<HypeGraphDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<HypeGraphDocument>({
      View: given => HypeGraph({ ...given, together: togetherOf(host, given.item) }),
      empty: () => ({ trends: [], triggers: [], influences: [] }),
      follow: followElements,
      /* several can be selected: every trend and trigger by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => [...doc.trends.map((_, at) => `t.${at}`), ...doc.triggers.map((_, at) => `g.${at}`)],
        remove: removeElements,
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
     graph begins, and a first one begins this year. Its id tells it from another of the same name that somebody else
     adds. */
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
          return `g.${doc.triggers.push({ id: newShortGuid(), name: 'New trigger', at: monthText(place.month), row: place.row }) - 1}`;
        }
        return `t.${
          doc.trends.push({
            id: newShortGuid(),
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
                          name => void change(doc => void (nth(doc.triggers, at).name = name || 'Trigger')),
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
                                nth(doc.triggers, at).at = value;
                              }
                            }),
                          locked,
                        ),
                      ],
                    ],
                  ],
                  influences(doc, 'trigger', at, sheets),
                  host.properties.leads(trigger.link, sheets, (doc, link) => void (nth(doc.triggers, at).link = link)),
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
            by(nth(doc.trends, at));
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
                    trend[nth(ENDS, i)] ?? '',
                    value => {
                      set(trend => {
                        if (!value) {
                          trend[nth(ENDS, i)] = undefined;
                        } else if (isMonth(value)) {
                          trend[nth(ENDS, i)] = value;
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
            host.properties.leads(trend.link, sheets, (doc, link) => void (nth(doc.trends, at).link = link)),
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

/* how wide a month is, and how wide in a graph of many years; how high a row and a banner in it; the room for the
   names before the first banner; the margin around the plane */
export const GRID = { month: 5, narrow: 4, row: 44, banner: 24, names: 190, margin: 18 } as const;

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
