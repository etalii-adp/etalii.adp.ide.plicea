/* A service, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one unless a
   level says so. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'service',
  called: 'application-service',
  label: 'Service',
  icon: 'server',
  colour: 'blue',
  takes: ['group', 'srcproject', 'schema'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Services'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 520;
