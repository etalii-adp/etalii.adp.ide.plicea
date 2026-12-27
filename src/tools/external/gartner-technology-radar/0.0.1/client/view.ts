import type { ToolHost, Item } from '../../../../../core/client/common/tool/kit';
import {
  type Shown,
  choice,
  placesOf,
  removes,
  typed,
  toolBy,
  type Tool,
  useLive,
  selectingOf,
} from '../../../../../core/client/common/tool/kit';
import { newShortGuid } from '../../../../../core/platform/ids';
import { followElements } from './follow';
import type { VNode } from 'preact';
import type { HypeCycleDocument, Plateau } from '../document';
import { PHASES, phaseOf, PLATEAUS } from './operations';
import { nth } from '../../../../../core/platform/present';

export { PHASES, phaseOf, PLATEAUS };

/* how far along the curve a trend that is added by a double click starts: at the peak */
const PEAK = 22;

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ HypeCycle }: { HypeCycle: (props: Shown<HypeCycleDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<HypeCycleDocument>({
      View: HypeCycle,
      empty: () => ({ trends: [] }),
      follow: followElements,
      /* several can be selected: every trend by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => doc.trends.map((_, at) => String(at)),
        remove: (doc, elements) => {
          placesOf(elements).forEach(at => void doc.trends.splice(at, 1));
        },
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

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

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

/* what HypeCycle is drawn with (useHypeCycle) */
export type DrawnHypeCycle =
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
      doc: {
        readonly trends: ReadonlyArray<{
          readonly id?: string;
          readonly name: string;
          readonly at: number;
          readonly plateau: Plateau;
          readonly note?: string | undefined;
          readonly link?: string | undefined;
        }>;
      };
      flat: number[];
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
    };

/* what HypeCycle shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useHypeCycle({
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
}: Shown<HypeCycleDocument>): DrawnHypeCycle {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<HypeCycleDocument>(kept);
  if (!doc?.trends.length) {
    return { stop: 0 as const, up };
  }
  /* on the plateau the names go over and under the curve by turns, so they do not run into each other */
  const flat = doc.trends
    .map((trend, i) => ({ trend, i }))
    .filter(one => one.trend.at >= 78)
    .sort((a, b) => a.trend.at - b.trend.at)
    .map(one => one.i);
  /* what is selected, as on every canvas: a trend is dragged along the curve and stays on it, and what is selected
     with it goes as far along */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element => {
      const trend = doc.trends[Number(element)];
      if (!trend) {
        return undefined;
      }
      const to = (dx: number): number => alongAt(x(trend.at) + dx);
      return {
        within: dx => [x(to(dx)) - x(trend.at), y(to(dx)) - y(trend.at)],
        by: (doc, dx) => void (nth(doc.trends, Number(element)).at = to(dx)),
      };
    },
    { live },
  );
  return { stop: 1 as const, host, item, pick, named, open, locked, up, doc, flat, selecting };
}
