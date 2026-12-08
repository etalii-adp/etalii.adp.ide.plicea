/* Diagram: technology radars, the trends on the curve of a hype cycle. */
import { alongAt, HypeCycle, phaseOf, PLATEAUS } from './tools-view.tsx';
import type { HypeCycleDocument, Plateau } from '../tools-document';
import { host } from '../../../../client/common/tool/host';
import { choice, placesOf, removes, typed, toolBy, type Tool } from '../../../../client/common/tool/kit';

/* how far along the curve a trend that is added by a double click starts: at the peak */
const PEAK = 22;

export const view: Tool = toolBy(() =>
  host.documents.editor<HypeCycleDocument>({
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
          host.documents.leads(trend.link, sheets, (doc, link) => void (doc.trends[at].link = link)),
          removes('trend', () => void change(doc => void doc.trends.splice(at, 1), ''), locked),
        ],
      };
    },
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
