/* What each function of the target audience personas diagram's agent statement tells the agent beside its name,
   description and parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does,
   and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_topic: {
    title: 'Add a topic to a personas diagram',
    effect: { does: 'adds' },
    examples: [{ name: 'Night bus to the airport', color: 'blue', icon: 'truck' }],
  },
  change_topic: { title: 'Change a topic of a personas diagram', effect: { does: 'changes' } },
  add_persona: {
    title: 'Add a persona to a personas diagram',
    effect: { does: 'adds' },
    examples: [
      { name: 'Works night shifts', descriptions: [{ entry: 'Goals', text: 'To be home before the children wake.' }] },
    ],
  },
  change_persona: { title: 'Change a persona of a personas diagram', effect: { does: 'changes' } },
  add_opinion: {
    title: 'Give a persona an opinion on a topic',
    effect: { does: 'adds' },
    when: 'Use it to say what one persona thinks of one product, feature or other topic, in the words that persona would use. Whoever fills the diagram holds these opinions against what people really say, to find out whether they understand their target audience.',
    examples: [
      {
        persona: 'Works night shifts',
        topic: 'Night bus to the airport',
        name: 'Would take it every week',
        color: 'green',
      },
    ],
  },
  change_opinion: {
    title: 'Change an opinion of a personas diagram',
    effect: { does: 'changes' },
    when: 'Use it too where what people really say turns out to differ from the opinion in the diagram.',
    examples: [{ persona: 'Works night shifts', topic: 'Night bus to the airport', name: 'Too early in the morning' }],
  },
  add_entry: {
    title: 'Add an entry all of a sort are described by',
    effect: { does: 'adds' },
    when: 'Use it to let every persona, every topic or every opinion be described by something more.',
    examples: [{ of: 'persona', name: 'How to reach them' }],
  },
  change_entry: { title: 'Rename or move an entry', effect: { does: 'changes' } },
  remove_entry: {
    title: 'Remove an entry from all of a sort',
    effect: { does: 'removes' },
    when: 'Use it only where the person asked for it, as it takes away what is written under it of every one of that sort.',
  },
  describe_elements: {
    title: 'Describe topics, personas and opinions',
    effect: { does: 'changes' },
    when: 'Use it to write under the entries of several at once, as one change.',
    examples: [
      {
        elements: [
          { persona: 'Works night shifts', descriptions: [{ entry: 'Goals', text: 'To be home before seven.' }] },
        ],
      },
    ],
  },
  import_diagram: {
    title: 'Import into a personas diagram',
    effect: { does: 'adds' },
    when: 'Use it rather than the single functions to fill a diagram in one call.',
    examples: [
      {
        entries: [{ of: 'persona', name: 'Goals' }],
        topics: [{ name: 'Night bus to the airport' }],
        personas: [
          { name: 'Works night shifts', descriptions: [{ entry: 'Goals', text: 'To be home before seven.' }] },
        ],
        opinions: [{ persona: 'Works night shifts', topic: 'Night bus to the airport', name: 'Would take it' }],
      },
    ],
  },
  remove_element: { title: 'Remove from a personas diagram', effect: { does: 'removes' } },
  set_layout: { title: 'Tidy a personas diagram up', effect: { does: 'changes' } },
};
