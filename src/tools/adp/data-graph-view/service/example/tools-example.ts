/* A graph view in the showcase's example data, as the project has it now: it no longer names the graph it shows where that item is
   gone. */
import type { ToolExample } from '../../../../service/example';

export const example: ToolExample = {
  now: (text, ask) => ask.naming(text, 'link'),
};
