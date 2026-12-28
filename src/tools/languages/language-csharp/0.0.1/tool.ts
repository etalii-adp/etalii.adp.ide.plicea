/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The C#
   language is a language tool (etalii.adp spec 126, story 6): it has no kind, no document and no view. It says which
   files it serves, and that their language service is the Roslyn language server, a program of Microsoft's that runs
   on the .NET runtime of the computer Plicea runs on; the sessions with it, the protocol and what the editor shows are
   the IDE's part for languages (ide-language), the same for every language. It loads the projects it opens with
   MSBuild, which runs what they say, so it starts only in a project the person trusts; and it is started with its
   reports of use switched off (FR-031). Its settings panel (Settings > Tools, under its row) names the program and
   the runtime, and offers to download and install each where it is not there. */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, what Settings > Tools call it, and the files it
   serves */
export const named = {
  name: 'language-csharp',
  formerly: ['csharplang'],
  label: 'C# language',
  serves: ['.cs'],
} as const satisfies ToolNamed;

/* the IDE's part for languages, which keeps its sessions, starts its program and tells Problems what it finds */
export const needs = [
  { tool: 'ide-language', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-color-schemes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what its service reaches beyond the project (ide-io): the Roslyn language server, which it starts, dotnet, which it
   asks for its runtimes, and the hosts their publisher's files are downloaded from where a person asks for that
   (installable.ts) */
export const io = {
  commands: ['roslyn-language-server', 'dotnet'],
  hosts: ['api.nuget.org', 'builds.dotnet.microsoft.com'],
} as const satisfies ToolIo;

/* how far it is: the language server is one its publisher still calls a preview */
export const tag = 'preview';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Check C# files as you type, and look up what a name is and where it is used.',
  keywords: ['C#', '.NET', 'language server', 'LSP', 'Roslyn', 'errors', 'completion', 'go to definition'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): its language service is a program, which a browser cannot
   start */
export const runsOn = ['local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, tag, runsOn, discovery } satisfies ToolShared;
