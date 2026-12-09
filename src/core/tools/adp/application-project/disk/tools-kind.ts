/* A source project, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one unless
   a level says so. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'srcproject',
  called: 'application-project',
  label: 'Source project',
  icon: 'package',
  colour: 'blue',
  takes: ['srcfile', 'group'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Applications'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 530;
