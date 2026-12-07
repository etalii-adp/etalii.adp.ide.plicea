import { Knowledge } from './tools-view.tsx';
import type { KnowledgeDocument } from '../tools-document';
import { host } from '../../../../client/common/tool/host';
import { removes, typed, type PropRow, toolBy, type Tool } from '../../../../client/common/tool/kit';

export const view: Tool = toolBy(() =>
  host.documents.editor<KnowledgeDocument>({
    View: Knowledge,
    empty: () => ({ properties: [{ name: 'Title', type: 'title' }], entries: [] }),
    onto: 'the designer',
    offers: [{ title: 'Entries', entries: [{ id: 'entry', label: 'Entry', icon: 'table', colour: 'yellow' }] }],
    add: doc =>
      String(
        doc.entries.push({ cells: doc.properties.map(property => (property.type === 'title' ? 'New entry' : '')) }) - 1,
      ),
    sheet: (doc, element, sheets) => {
      const at = Number(element);
      const entry = doc.entries[at];
      if (!entry) return null;
      const { change, locked } = sheets;
      const title = doc.properties.findIndex(property => property.type === 'title');
      return {
        icon: 'table',
        title: entry.cells[Math.max(0, title)] || 'Entry',
        subtitle: 'Entry',
        groups: [
          [
            'Entry',
            [
              ...doc.properties.map((property, i): PropRow => [
                property.name,
                typed(
                  entry.cells[i] ?? '',
                  value => void change(doc => void (doc.entries[at].cells[i] = value)),
                  locked,
                ),
              ]),
              ['In', sheets.item.name],
            ],
          ],
          host.documents.leads(entry.link, sheets, (doc, link) => void (doc.entries[at].link = link)),
          removes('entry', () => void change(doc => void doc.entries.splice(at, 1), ''), locked),
        ],
      };
    },
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
