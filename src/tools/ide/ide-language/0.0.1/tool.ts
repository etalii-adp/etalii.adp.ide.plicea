/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The help of a language (etalii.adp spec 126): what a language service finds in the files of a
   project, and what it says of a place in one, shown in the code editor and the Problems. It knows no language: which
   files a language has and where its language service comes from is said by the language's own tool (served.ts,
   LanguageSaid), which hands on the calls made here (calls.ts). */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what it runs itself on the computer the program runs on: how much memory a language service uses, as the system
   says it */
export const io = { commands: ['ps', 'tasklist'] } as const;

export const tool = {
  system: true,
  needs,
  runsOn,
  io,
} satisfies ToolShared;
