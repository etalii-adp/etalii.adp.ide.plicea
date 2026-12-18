import type { Shown } from '../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { HypeCycleDocument, Plateau } from '../document';
import { choice, placesOf, removes, typed, toolBy, type Tool } from '../../../../core/client/common/tool/kit';

/* how far along the curve a trend that is added by a double click starts: at the peak */
const PEAK = 22;

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ HypeCycle }: { HypeCycle: (props: Shown<HypeCycleDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<HypeCycleDocument>({
      View: HypeCycle,
      empty: () => ({ trends: [] }),
      /* several can be selected: every trend by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => doc.trends.map((_, at) => String(at)),
        remove: (doc, elements) => placesOf(elements).forEach(at => void doc.trends.splice(at, 1)),
      },
      offers: [{ title: 'Trends', entries: [{ id: 'trend', label: 'Trend', icon: 'hypecycle', colour: 'orange' }] }],
      add: (doc, { at }) => {
        const along = at ? alongAt(at.x) : PEAK;
        return String(doc.trends.push({ name: 'New trend', at: along, plateau: '5 to 10 years' }) - 1);
      },
      sheet: (doc, element, sheets) => {
        const at = Number(element);
        const trend = doc.trends[at];
        if (!trend) return null;
        const { change, locked } = sheets;
        return {
          icon: 'hypecycle',
          title: trend.name,
          subtitle: phaseOf(trend.at),
          groups: [
            [
              'Trend',
              [
                [
                  'Name',
                  typed(trend.name, name => void change(doc => void (doc.trends[at].name = name || 'Trend')), locked),
                ],
                ['Phase', phaseOf(trend.at)],
                [
                  'Along the curve',
                  typed(
                    String(trend.at),
                    value => {
                      const along = Number(value);
                      void change(doc => {
                        if (Number.isFinite(along)) doc.trends[at].at = Math.min(100, Math.max(0, Math.round(along)));
                      });
                    },
                    locked,
                  ),
                ],
                [
                  'Plateau in',
                  choice(
                    trend.plateau,
                    PLATEAUS.map(([plateau]) => plateau),
                    plateau => void change(doc => void (doc.trends[at].plateau = plateau as Plateau)),
                    locked,
                  ),
                ],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Note',
              [
                [
                  'Note',
                  typed(
                    trend.note ?? '',
                    note => void change(doc => void (doc.trends[at].note = note || undefined)),
                    locked,
                    true,
                  ),
                ],
              ],
            ],
            host.properties.leads(trend.link, sheets, (doc, link) => void (doc.trends[at].link = link)),
            removes('trend', () => void change(doc => void doc.trends.splice(at, 1), ''), locked),
          ],
        };
      },
    }),
  );

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* the plane the curve is drawn on */
export const PLANE = { width: 740, height: 430, left: 56, right: 690, top: 34, bottom: 340 } as const;

/* the phases, each with where along the curve it ends */
export const PHASES: [name: string, to: number][] = [
  ['Innovation trigger', 12],
  ['Peak of inflated expectations', 32],
  ['Trough of disillusionment', 54],
  ['Slope of enlightenment', 78],
  ['Plateau of productivity', 100],
];

export const phaseOf = (at: number): string => (PHASES.find(phase => at <= phase[1]) ?? PHASES[4])[0];

/* the colour of each time to the plateau */
export const PLATEAUS: [plateau: Plateau, colour: string][] = [
  ['under 2 years', 'green'],
  ['2 to 5 years', 'blue'],
  ['5 to 10 years', 'yellow'],
  ['over 10 years', 'purple'],
  ['obsolete before', 'red'],
];

/* how high expectations are at a place along the curve, from 0 to 1: the peak, and then the rise to the plateau */
const expected = (at: number): number => Math.exp(-(((at - 22) / 11) ** 2)) + 0.55 / (1 + Math.exp(-(at - 54) / 8));

export const x = (at: number): number => PLANE.left + (at / 100) * (PLANE.right - PLANE.left);

export const y = (at: number): number => PLANE.bottom - expected(at) * (PLANE.bottom - PLANE.top - 10);

/* how far along the curve a place across the plane is */
export const alongAt = (across: number): number =>
  Math.min(100, Math.max(0, Math.round(((across - PLANE.left) / (PLANE.right - PLANE.left)) * 100)));

export const CURVE = Array.from({ length: 201 }, (_, i) => `${x(i / 2).toFixed(1)},${y(i / 2).toFixed(1)}`).join(' ');
