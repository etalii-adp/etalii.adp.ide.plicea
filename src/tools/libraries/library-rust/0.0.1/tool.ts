/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The Rust
   library is what the Rust tools share (the solution, the project and the tests): Cargo.toml files read with where each
   part is written and changed by splices, the targets of a crate and the tests of Rust files, the errors of a build by
   cargo and the results of a run of tests, and the calls that build, check, test and run with the cargo of the computer
   the program runs on. It knows no file of its own and has no kind: it cannot be placed in the hierarchy (etalii.adp
   spec 113, FR-007). The tools that use it depend on it as on any tool. */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the icons its bar of actions draws, the faces of the
   page its runs report through, and ide-io, which runs cargo */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, runsOn } satisfies ToolShared;
