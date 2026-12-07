/* A mind map, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'mindmap',
  called: 'knowledge-mind-map',
  label: 'Mind map',
  icon: 'mindmap',
  colour: 'purple',
  stored: '.mm',
  tool: 'mind',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'mindmap',
    option: 'Mind map diagram',
    about: 'Ideas that branch out from one topic',
    item: 'Mind map',
    itemAbout: 'A mind map to collect ideas in, around one topic.',
  },
} as const satisfies ToolKind;
