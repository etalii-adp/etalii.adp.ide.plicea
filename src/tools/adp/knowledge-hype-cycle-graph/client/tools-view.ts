import { HypeGraph, PHASES, phasesOf, placeAt } from './tools-view.tsx';
import type { HypeGraphDocument } from '../tools-document';
import { host } from '../../../../client/common/tool/host';
import {
  choice,
  isMonth,
  monthName,
  monthOf,
  monthText,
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
} from '../../../../client/common/tool/kit';

type Trend = HypeGraphDocument['trends'][number];
type Influence = HypeGraphDocument['influences'][number];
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
          add: other => void change(doc => void doc.influences.push({ [from]: at, to: Number(other) } as Influence)),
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
/* what is left of the influences once a trend or a trigger is gone: none that named it, and the others by the places
   that are left */
const without = (list: Influence[], what: 'trend' | 'trigger', at: number): Influence[] => {
  const up = (place: number | undefined): number | undefined =>
    place === undefined ? undefined : place - (place > at ? 1 : 0);
  return list
    .filter(influence => influence[what] !== at && !(what === 'trend' && influence.to === at))
    .map(influence =>
      what === 'trend'
        ? { ...influence, trend: up(influence.trend), to: up(influence.to)! }
        : { ...influence, trigger: up(influence.trigger) },
    );
};

export const view: Tool = toolBy(() =>
  host.documents.editor<HypeGraphDocument>({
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
      if (entry === 'trigger')
        return `g.${doc.triggers.push({ name: 'New trigger', at: monthText(place.month), row: place.row }) - 1}`;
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
                            if (isMonth(value)) doc.triggers[at].at = value;
                          }),
                        locked,
                      ),
                    ],
                  ],
                ],
                influences(doc, 'trigger', at, sheets),
                host.documents.leads(trigger.link, sheets, (doc, link) => void (doc.triggers[at].link = link)),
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
      if (!trend) return null;
      const set = (by: (trend: Trend) => void): void => void change(doc => by(doc.trends[at]));
      /* a month that is typed is taken when it is one */
      const month = (value: string, by: (trend: Trend, month: string) => void): void =>
        set(trend => {
          if (isMonth(value)) by(trend, value);
        });
      const shown = phasesOf(trend);
      return {
        icon: 'hypegraph',
        title: trend.name,
        subtitle: `Trend · ${shown.map(phase => phase.name).join(', ')}`,
        groups: [
          [
            'Identity',
            [
              ['Name', typed(trend.name, name => set(trend => void (trend.name = name || 'Trend')), locked)],
              [
                'Description',
                typed(
                  trend.description ?? '',
                  text => set(trend => void (trend.description = text || undefined)),
                  locked,
                  true,
                ),
              ],
              [
                'Tags',
                typed(
                  (trend.tags ?? []).join(', '),
                  text =>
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
                    }),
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
                  value =>
                    month(value, (trend, start) => {
                      trend.start = start;
                      if (monthOf(trend.stop) < monthOf(start)) trend.stop = start;
                    }),
                  locked,
                ),
              ],
              [
                'Stop',
                typed(
                  trend.stop,
                  value =>
                    month(
                      value,
                      (trend, stop) => void (trend.stop = monthOf(stop) < monthOf(trend.start) ? trend.start : stop),
                    ),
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
                  count => set(trend => void (trend.phases = Number(count))),
                  locked,
                ),
              ],
              /* where each phase but the last one ends; left empty, the phases are equally long */
              ...shown.slice(0, -1).map((phase, i): [string, PropField] => [
                `${phase.name} ends`,
                typed(
                  trend[ENDS[i]] ?? '',
                  value =>
                    set(trend => {
                      if (!value) trend[ENDS[i]] = undefined;
                      else if (isMonth(value)) trend[ENDS[i]] = value;
                    }),
                  locked,
                ),
              ]),
              ['Each until', shown.map(phase => `${phase.name} to ${monthName(Math.ceil(phase.to) - 1)}`).join(' · ')],
            ],
          ],
          influences(doc, 'trend', at, sheets),
          host.documents.leads(trend.link, sheets, (doc, link) => void (doc.trends[at].link = link)),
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

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
