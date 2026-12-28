import {
  type Diagram,
  type DiagramShown,
  type NamedControls,
  type PlaneBox,
  type Shown,
  type Together,
  type Tool,
  choice,
  namedControls,
  placesOf,
  removes,
  togetherOf,
  toolBy,
  typed,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import { newShortGuid } from '../../../../../core/platform/ids';
import { followElements } from './follow';
import type { VNode } from 'preact';
import type { HypeCycleDocument, Plateau } from '../document';
import { PHASES, phaseOf, PLATEAUS } from './operations';
import { nth } from '../../../../../core/platform/present';

export { PHASES, phaseOf, PLATEAUS };

/* how far along the curve a trend that is added by a double click starts: at the peak */
const PEAK = 22;

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  HypeCycle,
}: {
  HypeCycle: (props: Shown<HypeCycleDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<HypeCycleDocument>({
      View: given => HypeCycle({ ...given, together: togetherOf(host, given.item) }),
      empty: () => ({ trends: [] }),
      follow: followElements,
      /* several can be selected: every trend by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => doc.trends.map((_, at) => String(at)),
        remove: removeTrends,
      },
      offers: [{ title: 'Trends', entries: [{ id: 'trend', label: 'Trend', icon: 'hypecycle', colour: 'orange' }] }],
      add: (doc, { at }) => {
        const along = at ? alongAt(at.x) : PEAK;
        /* its id tells it from another of the same name that somebody else adds */
        return String(
          doc.trends.push({ id: newShortGuid(), name: 'New trend', at: along, plateau: '5 to 10 years' }) - 1,
        );
      },
      sheet: (doc, element, sheets) => {
        const at = Number(element);
        const trend = doc.trends[at];
        if (!trend) {
          return null;
        }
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
                  typed(
                    trend.name,
                    name => void change(doc => void (nth(doc.trends, at).name = name || 'Trend')),
                    locked,
                  ),
                ],
                ['Phase', phaseOf(trend.at)],
                [
                  'Along the curve',
                  typed(
                    String(trend.at),
                    value => {
                      const along = Number(value);
                      void change(doc => {
                        if (Number.isFinite(along)) {
                          nth(doc.trends, at).at = Math.min(100, Math.max(0, Math.round(along)));
                        }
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
                    plateau => void change(doc => void (nth(doc.trends, at).plateau = plateau as Plateau)),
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
                    note => void change(doc => void (nth(doc.trends, at).note = note || undefined)),
                    locked,
                    true,
                  ),
                ],
              ],
            ],
            host.properties.leads(trend.link, sheets, (doc, link) => void (nth(doc.trends, at).link = link)),
            removes('trend', () => void change(doc => void doc.trends.splice(at, 1), ''), locked),
          ],
        };
      },
    }),
  );

/* the plane the curve is drawn on */
export const PLANE = { width: 740, height: 430, left: 56, right: 690, top: 34, bottom: 340 } as const;

/* how high expectations are at a place along the curve, from 0 to 1: the peak, and then the rise to the plateau */
const expected = (at: number): number => Math.exp(-(((at - 22) / 11) ** 2)) + 0.55 / (1 + Math.exp(-(at - 54) / 8));

export const x = (at: number): number => PLANE.left + (at / 100) * (PLANE.right - PLANE.left);

export const y = (at: number): number => PLANE.bottom - expected(at) * (PLANE.bottom - PLANE.top - 10);

/* how far along the curve a place across the plane is */
export const alongAt = (across: number): number =>
  Math.min(100, Math.max(0, Math.round(((across - PLANE.left) / (PLANE.right - PLANE.left)) * 100)));

export const CURVE = Array.from({ length: 201 }, (_, i) => `${x(i / 2).toFixed(1)},${y(i / 2).toFixed(1)}`).join(' ');

/* takes trends away, from the last to the first so that the places of the others hold */
function removeTrends(doc: HypeCycleDocument, elements: readonly string[]): void {
  for (const at of placesOf(elements)) {
    doc.trends.splice(at, 1);
  }
}

/** What a technology radar is drawn with. */
export interface DrawnHypeCycle {
  readonly diagram: Diagram<HypeCycleDocument>;
  readonly controls: NamedControls;
  /* where a trend that another person marked shows, by its id */
  readonly boxOf: (id: string) => PlaneBox | undefined;
  /* the trends on the plateau, from the first to the last: their names go over and under the curve by turns, so that
     they do not run into each other */
  readonly flat: readonly number[];
}

/* what the others know a trend by: its id, or its name where it has none (follow.ts) */
const keyOf = (one: { readonly id?: string; readonly name: string } | undefined): string | undefined =>
  one && (one.id ?? one.name);

/** What the page of a technology radar keeps, and what its events do. */
export function useHypeCycle(shown: Shown<HypeCycleDocument> & DiagramShown<HypeCycleDocument>): DrawnHypeCycle {
  /* a trend is dragged along the curve and stays on it, and what is selected with it goes as far along */
  const diagram = useDiagram<HypeCycleDocument>(shown, {
    name: 'The technology radar',
    field: '.km-edit',
    mover: (element, doc) => {
      const trend = doc?.trends[Number(element)];
      if (!trend) {
        return undefined;
      }
      const to = (dx: number): number => alongAt(x(trend.at) + dx);
      return {
        within: dx => [x(to(dx)) - x(trend.at), y(to(dx)) - y(trend.at)],
        by: (doc, dx) => void (nth(doc.trends, Number(element)).at = to(dx)),
      };
    },
    idOf: (doc, element) => keyOf(doc.trends[Number(element)]),
  });
  const controls = namedControls(shown, diagram, {
    nameOf: (doc, element) => doc.trends[Number(element)]?.name,
    setName: (doc, element, name) => void (nth(doc.trends, Number(element)).name = name),
    remove: removeTrends,
    linkKey: (doc, element) => doc.trends[Number(element)]?.id ?? `@t.${element}`,
  });
  const trends = diagram.doc?.trends ?? [];
  const flat = trends
    .map((trend, i) => ({ trend, i }))
    .filter(one => one.trend.at >= 78)
    .sort((a, b) => a.trend.at - b.trend.at)
    .map(one => one.i);
  const boxOf = (id: string): PlaneBox | undefined => {
    const trend = trends.find(one => keyOf(one) === id);
    return trend && { x: x(trend.at) - 9, y: y(trend.at) - 9, width: 18, height: 18 };
  };
  return { diagram, controls, boxOf, flat };
}
