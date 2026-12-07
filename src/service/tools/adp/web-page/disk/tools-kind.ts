/* A web page, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'page',
  called: 'web-page',
  label: 'Web page',
  icon: 'window',
  colour: 'teal',
  stored: ['page.html', 'page.css'],
  tool: 'page',
  word: 'Designer',
  files: true,
} as const satisfies ToolKind;
