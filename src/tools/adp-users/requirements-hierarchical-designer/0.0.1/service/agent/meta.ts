/* What each function of the Hierarchical Requirement Designer's agent statement tells the agent beside its name,
   description and parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does,
   and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_item: {
    title: 'Add an item',
    effect: { does: 'adds' },
    when: 'Use it for a part of the subject that holds requirements or further items, at the top or in another item.',
    examples: [{ title: 'Checkout', description: 'What a customer does between the basket and the receipt.' }],
  },
  add_requirement: {
    title: 'Add a requirement',
    effect: { does: 'adds' },
    examples: [
      {
        into: 'ITEM-0001',
        title: 'An order is confirmed by e-mail.',
        tags: ['mail'],
        category: 'functional',
        state: 'proposed',
      },
    ],
  },
  change_entry: {
    title: 'Change an item or a requirement',
    effect: { does: 'changes' },
    when: 'Use it to retitle or describe an entry, to set its tags, or to set or clear the category and the state of a requirement.',
  },
  move_entry: {
    title: 'Move an item or a requirement',
    effect: { does: 'changes' },
    when: 'Use it to put an entry into another item, at the top, or at another place among the entries beside it; what is in it moves with it.',
  },
  remove_entry: { title: 'Remove an item or a requirement', effect: { does: 'removes' } },
  add_assessment: {
    title: 'Add an assessment',
    effect: { does: 'adds' },
    when: 'Use it to keep a question, a remark, a warning or an idea about an entry, rather than writing it into the description.',
  },
  resolve_assessment: { title: 'Resolve or reopen an assessment', effect: { does: 'changes' } },
  remove_assessment: { title: 'Remove an assessment', effect: { does: 'removes' } },
  read_lists: {
    title: 'Read the lists and filters',
    effect: { does: 'reads' },
    when: 'Use it before you change a tag, a category, a state or a stored filter.',
  },
  add_list_member: {
    title: 'Add a category or a state',
    effect: { does: 'adds' },
    examples: [{ list: 'state', name: 'deferred', colour: 'orange' }],
  },
  change_list_member: {
    title: 'Change a tag, a category or a state',
    effect: { does: 'changes' },
    examples: [{ list: 'tag', name: 'legal', new_name: 'compliance', colour: 'purple' }],
  },
  remove_list_member: { title: 'Remove a tag, a category or a state', effect: { does: 'removes' } },
  store_filter: {
    title: 'Store a filter',
    effect: { does: 'adds' },
    examples: [{ name: 'Open legal work', query: '#legal @proposed' }],
  },
  rename_filter: { title: 'Rename a stored filter', effect: { does: 'changes' } },
  remove_filter: { title: 'Remove a stored filter', effect: { does: 'removes' } },
};
