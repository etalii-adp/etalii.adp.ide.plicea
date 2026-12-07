/* A hierarchical requirements, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'requirements',
  called: 'knowledge-requirements',
  label: 'Hierarchical requirements',
  icon: 'reqtree',
  colour: 'blue',
  stored: '.requirements.md',
  tool: 'reqs',
  word: 'Designer',
  areas: ['Knowledge management'],
  offer: {
    id: 'requirements',
    option: 'Hierarchical requirement designer',
    about: 'Goals, and the requirements under them',
    item: 'Requirements',
    itemAbout: 'The goals, and the requirements under them.',
  },
} as const satisfies ToolKind;
