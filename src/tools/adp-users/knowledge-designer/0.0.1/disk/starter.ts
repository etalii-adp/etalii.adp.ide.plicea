/* What a new knowledge table starts with: a small document that shows what the tool is for, which a person makes
   their own. */
import { month } from '../../../../../core/platform/starting';
import type { KnowledgeTableDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): KnowledgeTableDocument =>
  withShortGuids<KnowledgeTableDocument>(
    {
      properties: [
        { id: 'name', name: 'Name', type: 'text', title: true },
        {
          id: 'type',
          name: 'Type',
          type: 'selection',
          options: [
            { id: 'decision', name: 'Decision', colour: 'blue' },
            { id: 'insight', name: 'Insight', colour: 'green' },
            { id: 'question', name: 'Question', colour: 'orange' },
          ],
        },
        {
          id: 'tags',
          name: 'Tags',
          type: 'multipleSelection',
          options: [{ id: 'important', name: 'Important', colour: 'red' }],
        },
        { id: 'since', name: 'Since', type: 'date' },
        { id: 'settled', name: 'Settled', type: 'checkbox' },
        { id: 'follows', name: 'Follows from', type: 'relation' },
      ],
      views: [
        { id: 'all', name: 'All' },
        { id: 'open', name: 'Open', filter: [{ property: 'settled', operator: 'is-not-checked' }] },
      ],
      rows: [
        {
          id: 'first',
          cells: [
            { property: 'name', text: 'What we decided first' },
            { property: 'type', option: 'decision' },
            { property: 'since', date: month(0) + '-01' },
            { property: 'settled', checked: true },
          ],
        },
        {
          id: 'learned',
          cells: [
            { property: 'name', text: 'What we learned' },
            { property: 'type', option: 'insight' },
            { property: 'tags', options: [{ option: 'important' }] },
            { property: 'since', date: month(0) + '-01' },
          ],
        },
        {
          id: 'asked',
          cells: [
            { property: 'name', text: 'What we still ask ourselves' },
            { property: 'type', option: 'question' },
            { property: 'since', date: month(0) + '-01' },
            { property: 'follows', rows: [{ row: 'learned' }] },
          ],
        },
      ],
    },
    [
      'name',
      'type',
      'decision',
      'insight',
      'question',
      'tags',
      'important',
      'since',
      'settled',
      'follows',
      'all',
      'open',
      'first',
      'learned',
      'asked',
    ],
  );

/* What a new one starts with where the agent adds it, to fill it itself: its title column and the view of all rows, and no row. */
export const newEmptyFile = (): KnowledgeTableDocument =>
  withShortGuids<KnowledgeTableDocument>(
    {
      properties: [{ id: 'name', name: 'Name', type: 'text', title: true }],
      views: [{ id: 'all', name: 'All' }],
      rows: [],
    },
    ['name', 'all'],
  );
