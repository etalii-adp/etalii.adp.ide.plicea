/* A knowledge graph in the showcase's example data, as the project has it now: it no longer names the data it reads where that item is
   gone. */
import type { ToolExample } from '../../../../service/example';

export const example: ToolExample = {
  now: (text, ask) => ask.naming(text, 'link'),
};
