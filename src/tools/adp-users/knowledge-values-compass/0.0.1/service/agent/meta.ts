/* What each function of the values compass's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_values: {
    title: 'Add values to a values compass',
    effect: { does: 'adds' },
    examples: [{ values: [{ name: 'Honesty' }, { name: 'Freedom', description: 'Deciding for myself' }] }],
  },
  change_value: {
    title: 'Change a value of a values compass',
    effect: { does: 'changes' },
    when: 'Use it to rename a value, or to say what too little and too much of it is, in which situation it is lived by, and an example.',
    examples: [{ value: 'Courage', lacking: 'Cowardice', excess: 'Recklessness' }],
  },
  next_comparisons: {
    title: 'Next question of a values compass',
    effect: { does: 'reads' },
    when: 'Use it to interview the person: ask what it gives, and record the answer with record_comparisons.',
  },
  record_comparisons: {
    title: 'Record comparisons in a values compass',
    effect: { does: 'changes' },
    when: 'Use it once the person said which of two values matters more to them.',
    examples: [{ comparisons: [{ value: 'Honesty', against: 'Freedom', matters: 'more' }] }],
  },
  change_compass: { title: 'Change what a values compass asks', effect: { does: 'changes' } },
  remove_element: { title: 'Remove from a values compass', effect: { does: 'removes' } },
  start_over: { title: 'Weigh a values compass again', effect: { does: 'removes' } },
};
