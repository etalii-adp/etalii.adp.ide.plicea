/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The Rust
   language is a language tool (etalii.adp spec 126, story 6): it has no kind, no document and no view. It says which
   files it serves, and that their language service is rust-analyzer, a program of the Rust project on the computer
   Plicea runs on; the sessions with it, the protocol and what the editor shows are the IDE's part for languages
   (ide-language), the same for every language. rust-analyzer runs code of the project it opens, its build scripts and
   procedural macros, so it starts only in a project the person trusts. Its settings panel (Settings > Tools, under its
   row) names the program, and offers to download and install it where it is not there. */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-rust',
  formerly: ['rustlang'],
  label: 'Rust language',
  serves: ['.rs'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions, starts its program and tells Problems what it finds */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what its service reaches beyond the project (ide-io): rust-analyzer, which it starts, cargo, which it looks for, and
   the hosts its publisher's files are downloaded from where a person asks for that (installable.ts): GitHub hands a
   file of a release on from the second */
export const io = {
  commands: ['rust-analyzer', 'cargo'],
  hosts: ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'],
} as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Check Rust files as you type, and look up what a name is and where it is used.',
  keywords: ['Rust', 'language server', 'LSP', 'rust-analyzer', 'cargo', 'errors', 'completion', 'go to definition'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): its language service is a program, which a browser cannot
   start */
export const runsOn = ['local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, runsOn, discovery } satisfies ToolShared;
