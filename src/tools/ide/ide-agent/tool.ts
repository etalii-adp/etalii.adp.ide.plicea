/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/tools/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The Agent tool window of the IDE: the conversation with the agent a person set, and what the
   tools offer it of their documents (src/tools/_service/agent.ts). */
import type { ToolShared, ToolNeed } from '../../kind';

/* the tools it depends on (src/tools/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-markdown', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

export const tool = {
  system: true,
  needs,
} satisfies ToolShared;
