/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The Rust
   library is what the Rust tools share (the solution, the project and the tests): Cargo.toml files read with where each
   part is written and changed by splices, the targets of a crate and the tests of Rust files, the errors of a build by
   cargo and the results of a run of tests, and the calls that build, check, test and run with the cargo of the computer
   the program runs on. It knows no file of its own and has no kind: it cannot be placed in the hierarchy (etalii.adp
   spec 113, FR-007). The tools that use it depend on it as on any tool. Its settings panel (Settings > Tools, Rust) holds
   what all of them run with: the cargo program, the toolchain, the profile and the environment variables (settings.ts). */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the reader of TOML its
   Cargo.toml files are read with, the icons its bar of actions draws, the record its runs
   are kept in, the settings its defaults are read of, ide-io, which runs cargo, and ide-debug, whose
   words tell the agent what a build, a run of tests and a program came to */
export const needs = [
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-runs', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-toml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-console', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what its settings are kept under (rust is the kind of a Rust file), and what Settings > Tools call it */
export const named = { name: 'library-rust', formerly: ['cargo'], label: 'Rust' } as const satisfies ToolNamed;

/* what it runs itself: cargo, to say which one its settings lead to; each tool made of it declares it again */
export const io = { commands: ['cargo'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set where Cargo is, and what the Rust tools start with.',
  keywords: ['Rust', 'Cargo', 'settings', 'path', 'toolchain'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, runsOn, discovery } satisfies ToolShared;
