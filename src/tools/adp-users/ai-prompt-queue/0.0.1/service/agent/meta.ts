/* What each function of the prompt queue's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_prompts: {
    title: 'Add prompts to a queue',
    effect: { does: 'adds' },
    examples: [{ prompts: [{ type: 'Fix', prompt: 'Correct the typo on the start page.' }] }],
  },
  change_prompt: {
    title: 'Change a prompt of a queue',
    effect: { does: 'changes' },
    when: 'Use it to mark a prompt as being processed or processed, or to reword it.',
    examples: [{ place: 2, state: 'processed' }],
  },
  move_prompt: { title: 'Move a prompt in a queue', effect: { does: 'changes', repeatable: false } },
  remove_prompt: { title: 'Remove a prompt from a queue', effect: { does: 'removes', repeatable: false } },
  change_header: { title: 'Change what a prompt queue says of itself', effect: { does: 'changes' } },
};
