/* A test suite, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'testsuite',
  called: 'quality-test-suite',
  label: 'Test suite',
  icon: 'check',
  colour: 'green',
  stored: ['suite.yaml', 'cases.jsonl'],
  tool: 'check',
  word: 'Designer',
  shownFromText: true,
  run: 'queued',
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 330;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-symbols'];
