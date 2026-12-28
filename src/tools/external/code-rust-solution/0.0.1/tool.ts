/* A Rust solution: a Cargo.toml with a workspace, as cargo keeps the crates of a solution in the folders its members
   name (https://doc.rust-lang.org/cargo/reference/workspaces.html), shown wherever it is in the hierarchy as RustRover's
   project view shows a workspace, and opened in a designer of its members, of what its crates share and of its
   dependencies, or as its text. Every change is written into the TOML in place, so the file stays what cargo and a
   person wrote. It is built and checked, its tests are run, and the programs of its crates are run, from the run
   configurations of the title bar and the bar of its designer, with the cargo of the computer the program runs on
   (Peter, 2026-12-21). In the family Code, beside the Rust project. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-rust-solution',
  formerly: ['rustsln'],
  label: 'Rust solution',
  icon: 'layers',
  colour: 'red',
  /* the one name its file has */
  stored: 'Cargo.toml',
  tool: 'code-rust-solution',
  word: 'Designer',
  files: true,
  text: true,
  adopts: true,
  everywhere: true,
  /* its items are built, checked and run from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the Node.js tools, before the Rust project it
   holds */
export const at = 477;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-rust', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: cargo, which builds, checks, tests and runs the
   crates of the workspace */
export const io = { commands: ['cargo'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Manage a Cargo workspace and the crates in it.',
  keywords: ['Rust', 'Cargo', 'Cargo.toml', 'workspace', 'crates', 'solution'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
