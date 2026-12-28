/* A Rust project: the Cargo.toml of a crate and the folder it is in, as cargo reads it (a library, a program, or both),
   with the files of the folder under it, shown wherever it is in the hierarchy as RustRover's project view shows a crate,
   and opened in a designer of its package, its dependencies and its features, or as its text. Every change is written
   into the TOML in place, so the file stays what cargo and a person wrote. Its programs are run from the run
   configurations of the title bar and the bar of its designer, with the cargo of the computer the program runs on
   (Peter, 2026-12-21). In the family Code, after the Rust solution whose members hold it. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-rust-project',
  formerly: ['rustproj'],
  label: 'Rust project',
  icon: 'package',
  colour: 'red',
  /* the folder of its Cargo.toml, as RustRover's project view shows a crate: the Cargo.toml is the document, and the Rust
     files and folders it holds are under it */
  stored: ['./Cargo.toml'],
  takes: ['source-rust', 'code-rust-project-structure'],
  holdsFiles: true,
  holdsGroups: true,
  tool: 'code-rust-project',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  /* its programs are run from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the Rust solution that holds it */
export const at = 479;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-rust', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: cargo, which builds, checks, tests and runs the
   crate */
export const io = { commands: ['cargo'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set up a Rust crate: its targets, features and dependencies.',
  keywords: ['Rust', 'Cargo', 'Cargo.toml', 'crate', 'build', 'run', 'project'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
