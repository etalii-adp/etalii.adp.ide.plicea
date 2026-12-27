/* The tests of Node.js code for the test runner of Node.js (node:test), as the Test Explorer of Visual Studio Code and
   WebStorm's test runner show them (Peter, 2026-12-21): a Tests view added to a Node.js solution, a Node.js project and a
   folder of the hierarchy, which lists the tests of every package at or below it (package, file, test, in the suites of
   its describe calls), runs them (all, the failed ones, or those chosen) and shows what each came to, with its message
   and stack. It has no kind of its own: it adds the way Tests to those kinds (client/client.ts), and the tests are found
   and run by the service of the solution or project they are in, with the Node.js of the computer the program runs
   on. */
import type { ToolAddedTo, ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const needs = [
  { tool: 'code-nodejs-solution', range: '>=0.0.1 <1.0.0' },
  { tool: 'code-nodejs-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'structure-group', range: '>=0.0.1 <1.0.0' },
  { tool: 'structure-area', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-nodejs', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Run the tests of your Node.js packages, and see what failed.',
  keywords: ['Node.js', 'TypeScript', 'JavaScript', 'testing', 'unit tests', 'results'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: 'Node.JS Tests',
  kinds: ['adp/code-nodejs-solution', 'adp/code-nodejs-project', 'adp/structure-group', 'adp/structure-area'],
} as const satisfies ToolAddedTo;

export const tool = { needs, runsOn, discovery, addedTo } satisfies ToolShared;
