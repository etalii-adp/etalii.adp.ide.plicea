/* The tests of Rust code, as RustRover's test runner shows them (Peter, 2026-12-21): a Tests view added to a Rust
   solution, a Rust project and a folder of the hierarchy, which lists the tests of every crate at or below it (crate,
   file, test, in the modules it is written in), runs them (all, the failed ones, or those chosen) and shows what each
   came to, with its message and what it wrote. It has no kind of its own: it adds the way Tests to those kinds
   (client/client.ts), and the tests are found and run by the service of the solution or project they are in, with the
   cargo of the computer the program runs on. */
import type { ToolAddedTo, ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const needs = [
  { tool: 'code-rust-solution' },
  { tool: 'code-rust-project' },
  { tool: 'structure-group' },
  { tool: 'structure-area' },
  { tool: 'library-code-tests' },
  { tool: 'library-rust' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-io' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Run the tests of your Rust crates, and see what failed.',
  keywords: ['Rust', 'Cargo', 'testing', 'unit tests', 'results'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: 'Rust tests',
  kinds: ['adp/code-rust-solution', 'adp/code-rust-project', 'adp/structure-group', 'adp/structure-area'],
} as const satisfies ToolAddedTo;

export const tool = { needs, runsOn, discovery, addedTo } satisfies ToolShared;
