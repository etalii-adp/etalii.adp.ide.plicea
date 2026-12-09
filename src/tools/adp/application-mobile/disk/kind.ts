/* A mobile app, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one unless a
   level says so. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'mobileapp',
  called: 'application-mobile',
  label: 'Mobile app',
  icon: 'phone',
  colour: 'teal',
  takes: ['group', 'page', 'component', 'tscomponent', 'theme'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Mobile'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 510;
