/* A map in the showcase's example data, as the project has it now: a layer no longer names the data it shows where
   that item is gone. */
import type { ToolExample } from '../../../../service/example';

export const example: ToolExample = {
  now: (text, ask) => ask.naming(text, 'data'),
};
