/* What a new knowledge base starts with: a small document that shows what the tool is for, which a person makes
   their own. */
import { month } from '../../../../../client/tools/starting';
import type { KnowledgeDocument } from '../../../../../client/tools/adp/knowledge-base/tools-document';

export const starter = (): KnowledgeDocument => ({
  properties: [
    { name: 'Title', type: 'title' },
    { name: 'Type', type: 'select' },
    { name: 'Status', type: 'select' },
    { name: 'Owner', type: 'person' },
    { name: 'Updated', type: 'date' },
  ],
  entries: [
    { cells: ['What we decided first', 'Decision', 'Accepted', '', month(0) + '-01'] },
    { cells: ['What we learned', 'Insight', 'Draft', '', month(0) + '-01'] },
    { cells: ['What we still ask ourselves', 'Question', 'Open', '', month(0) + '-01'] },
  ],
});
