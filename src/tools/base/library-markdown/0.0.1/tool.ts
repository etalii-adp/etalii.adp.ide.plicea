/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Markdown is how
   every tool shows a Markdown text as it reads (client/markdown.tsx): the agent's answers, the documents of a Spec Kit
   project and the prompts of a prompt queue. It has no kind: it cannot be placed in the hierarchy (etalii.adp spec
   113, FR-007). It is a system tool, which cannot be taken away, because the IDE's agent, a system tool, shows its
   answers with it; the tools that show Markdown depend on it as on any tool. */
import type { ToolNeed, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

export const tool = {
  system: true,
  needs,
} satisfies ToolShared;
