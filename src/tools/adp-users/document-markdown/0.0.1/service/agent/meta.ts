/* What each function of the Markdown document's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and
   examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  write_document: {
    title: 'Write the whole Markdown document',
    effect: { does: 'removes' },
    when: 'Use it for a new document or a rewrite of all of it; to change a part, write_section or replace_text keeps the rest as it is.',
  },
  write_section: {
    title: 'Write a section of a Markdown document',
    effect: { does: 'removes' },
    when: 'Use it to rewrite or add one section; what the section said before is replaced.',
    examples: [{ heading: 'Risks', text: '- Supply runs late\n- Costs rise', level: 2 }],
  },
  replace_text: {
    title: 'Replace a passage of a Markdown document',
    effect: { does: 'changes', repeatable: false },
    when: 'Use it for a small change of a few words or lines, copying the passage exactly as read_document gives it.',
    examples: [{ find: 'in Q3', replace: 'in Q4' }],
  },
  append_text: { title: 'Add text at the end of a Markdown document', effect: { does: 'adds' } },
};
