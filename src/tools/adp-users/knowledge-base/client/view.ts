import type { Shown } from '../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { KnowledgeDocument } from '../document';
import { removes, typed, type PropRow, toolBy, type Tool } from '../../../../core/client/common/tool/kit';

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ Knowledge }: { Knowledge: (props: Shown<KnowledgeDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<KnowledgeDocument>({
      View: Knowledge,
      empty: () => ({ properties: [{ name: 'Title', type: 'title' }], entries: [] }),
      onto: 'the designer',
      offers: [{ title: 'Entries', entries: [{ id: 'entry', label: 'Entry', icon: 'table', colour: 'yellow' }] }],
      add: doc =>
        String(
          doc.entries.push({ cells: doc.properties.map(property => (property.type === 'title' ? 'New entry' : '')) }) -
            1,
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
            host.properties.leads(entry.link, sheets, (doc, link) => void (doc.entries[at].link = link)),
            removes('entry', () => void change(doc => void doc.entries.splice(at, 1), ''), locked),
          ],
        };
      },
    }),
  );

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table'] as const;

/* the colour a value of a property that is chosen from a few gets: the same value the same colour, wherever it is */
const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

export const colourOf = (value: string): string =>
  COLOURS[[...value].reduce((sum, character) => sum + character.charCodeAt(0), 0) % COLOURS.length];
