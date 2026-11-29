/* Designer: knowledge bases. */
import type { KnowledgeDocument } from '../types';
import { Knowledge } from './knowledge.tsx';
import { leadsTo, viewer } from './shared';

export const knowledgeTool = viewer<KnowledgeDocument>(Knowledge, (doc, element, item, named) => {
  const entry = doc.entries[Number(element)];
  if (!entry) return null;
  const title = doc.properties.findIndex(property => property.type === 'title');
  return {
    icon: 'table',
    title: entry.cells[Math.max(0, title)] || 'Entry',
    subtitle: 'Entry',
    groups: [
      [
        'Entry',
        [
          ...doc.properties.map((property, i): [string, string] => [property.name, entry.cells[i] ?? '']),
          ['In', item.name],
        ],
      ],
      leadsTo(named(entry.link)),
    ],
  };
});
