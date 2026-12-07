/* A dependency graph, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'depgraph',
  called: 'knowledge-dependency-graph',
  label: 'Dependency graph',
  icon: 'depgraph',
  colour: 'teal',
  stored: '.dgr',
  tool: 'deps',
  word: 'Diagram',
  areas: ['Knowledge management'],
  offer: {
    id: 'dependencies',
    option: 'Dependency graph',
    about: 'What has to be there before what',
    item: 'Dependency graph',
    itemAbout: 'A graph of what has to be there first.',
  },
} as const satisfies ToolKind;
