/* A knowledge table, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'knowledgetable',
  called: 'knowledge-designer',
  label: 'Knowledge table',
  icon: 'sheet',
  colour: 'yellow',
  stored: '.adp',
  tool: 'table',
  word: 'Designer',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'designer',
    option: 'Knowledge designer',
    about: 'Tables of what is known, with typed properties, views and relations',
    item: 'Knowledge',
    itemAbout: 'A table of what is known, to add properties and views to.',
  },
} as const satisfies ToolKind;
