/* A web page, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'page',
  called: 'web-page',
  label: 'Web page',
  icon: 'window',
  colour: 'teal',
  stored: ['page.ded', 'page.html', 'page.css'],
  tool: 'page',
  word: 'Designer',
} as const satisfies ToolKind;
