/* A web application, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one
   unless a level says so. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'webapp',
  called: 'application-web',
  label: 'Web application',
  icon: 'window',
  colour: 'teal',
  takes: ['group', 'page', 'component', 'tscomponent', 'theme'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Web'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 500;
