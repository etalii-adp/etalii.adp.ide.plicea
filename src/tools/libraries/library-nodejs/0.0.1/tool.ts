/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The Node.js
   library is what the Node.js tools share (the solution, the project and the tests): package.json files read with where
   each part is written and changed as npm leaves them, the tests of TypeScript and JavaScript files for the test runner
   of Node.js (node:test), the errors of a build by the TypeScript compiler and the results of a run of tests, and the
   calls that install, build, test and run with the Node.js of the computer the program runs on. It knows no file of its
   own and has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend
   on it as on any tool. */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the reader of XML the results of the tests are read
   with, the icons its bar of actions draws, the faces of the page its runs report through, ide-io, which runs node, and
   ide-debug, whose sessions its programs are debugged in */
export const needs = [
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, runsOn } satisfies ToolShared;
