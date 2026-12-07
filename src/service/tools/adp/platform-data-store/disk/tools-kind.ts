/* A data store, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one unless a
   level says so. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'datastore',
  called: 'platform-data-store',
  label: 'Data store',
  icon: 'database',
  colour: 'yellow',
  stored: '.store.yaml',
  tool: 'form',
  word: 'Designer',
} as const satisfies ToolKind;
