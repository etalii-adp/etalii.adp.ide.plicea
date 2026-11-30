/* What a new knowledge table starts with: a small document that shows what the tool is for, which a person makes
   their own. */
import { month } from '../../starting';
import type { KnowledgeTableDocument } from './tools-document';

export const starter = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'title' },
    {
      id: 'type',
      name: 'Type',
      type: 'selection',
      options: [
        { name: 'Decision', colour: 'blue' },
        { name: 'Insight', colour: 'green' },
        { name: 'Question', colour: 'orange' },
      ],
    },
    { id: 'tags', name: 'Tags', type: 'multipleSelection', options: [{ name: 'Important', colour: 'red' }] },
    { id: 'since', name: 'Since', type: 'date' },
    { id: 'settled', name: 'Settled', type: 'checkbox' },
    { id: 'follows', name: 'Follows from', type: 'relation' },
  ],
  rows: [
    {
      id: 'first',
      values: { name: 'What we decided first', type: 'Decision', since: month(0) + '-01', settled: true },
    },
    {
      id: 'learned',
      values: { name: 'What we learned', type: 'Insight', tags: ['Important'], since: month(0) + '-01' },
    },
    {
      id: 'asked',
      values: {
        name: 'What we still ask ourselves',
        type: 'Question',
        since: month(0) + '-01',
        follows: ['learned'],
      },
    },
  ],
  views: [{ name: 'All' }, { name: 'Open', filter: { property: 'settled', is: '' } }],
});
