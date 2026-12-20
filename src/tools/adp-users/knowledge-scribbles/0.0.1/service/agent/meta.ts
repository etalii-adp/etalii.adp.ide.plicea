/* What each function of the scribbles' agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_shape: {
    title: 'Add a scribbles shape',
    effect: { does: 'adds' },
    examples: [{ primitive: 'flowchart/decision', x: 300, y: 200, text: 'Approved?' }],
  },
  add_text: {
    title: 'Add a scribbles label or memo',
    effect: { does: 'adds' },
    when: 'Use it for text on its own; text inside a shape goes in add_shape or set_text.',
    examples: [{ text: 'Open questions', x: 40, y: 40, memo: true }],
  },
  add_line: {
    title: 'Connect two scribbles objects',
    effect: { does: 'adds' },
    when: 'Both ends are ids of objects already on the canvas, as read_document gives them.',
    examples: [{ from: 'a1', to: 'b2', end: 'arrow', route: 'curve' }],
  },
  set_text: { title: 'Change what a scribbles object says', effect: { does: 'changes' } },
  set_look: { title: 'Change how scribbles objects look', effect: { does: 'changes' } },
  move_objects: {
    title: 'Move scribbles objects',
    effect: { does: 'changes', repeatable: false },
    when: 'It moves by a distance, not to a place: calling it twice moves twice as far.',
  },
  remove_objects: { title: 'Remove scribbles objects', effect: { does: 'removes' } },
};
