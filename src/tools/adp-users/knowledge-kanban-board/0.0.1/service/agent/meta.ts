/* What each function of the Kanban board's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  find_board_items: {
    title: 'Find items on a Kanban board',
    effect: { does: 'reads' },
    when: 'Use it to see what somebody is working on, what is in a column, or whether something is on the board already.',
    examples: [{ assignee: 'Mira Hassan', column: 'Doing' }, { tag: 'design' }, { words: 'invoice' }],
  },
  add_board_item: {
    title: 'Add an item to a Kanban board',
    effect: { does: 'adds' },
    examples: [
      {
        title: 'Check the invoices of March',
        column: 'To do',
        description: '- [ ] Download them\n- [ ] Compare the totals',
        tags: ['finance'],
      },
    ],
  },
  change_board_item: {
    title: 'Change an item of a Kanban board',
    effect: { does: 'changes' },
    when: 'Use it to assign an item, tag it, or write or tick off something in its description.',
    examples: [{ board_item: 'Check the invoices of March', assignee: 'Mira Hassan' }],
  },
  move_board_item: {
    title: 'Move an item on a Kanban board',
    effect: { does: 'changes' },
    when: 'Use it when work on an item begins or ends, and to put what is most urgent at the top.',
    examples: [
      { board_item: 'Check the invoices of March', column: 'Doing' },
      { board_item: 'Call the supplier', before: 'Check the invoices of March' },
    ],
  },
  import_board_items: {
    title: 'Add many items to a Kanban board',
    effect: { does: 'adds' },
    when: 'Use it rather than add_board_item to bring many items in with one call, as from a plan or minutes read before.',
    examples: [{ items: [{ title: 'Book a room', column: 'To do', swimlane: 'Kick-off' }] }],
  },
  remove_board_item: { title: 'Remove an item from a Kanban board', effect: { does: 'removes' } },
  add_board_column: {
    title: 'Add a column to a Kanban board',
    effect: { does: 'adds' },
    examples: [{ name: 'In review', limit: 2, before: 'Done' }],
  },
  change_board_column: {
    title: 'Change a column of a Kanban board',
    effect: { does: 'changes' },
    when: 'Use it to rename or color a column, or to set how many items it may hold.',
  },
  move_board_column: { title: 'Move a column of a Kanban board', effect: { does: 'changes' } },
  remove_board_column: { title: 'Remove a column from a Kanban board', effect: { does: 'removes' } },
  add_board_swimlane: {
    title: 'Add a swimlane to a Kanban board',
    effect: { does: 'adds' },
    when: 'Use it to set apart what belongs together, as a team, a product or what is urgent.',
    examples: [{ name: 'Urgent', color: 'red' }],
  },
  change_board_swimlane: { title: 'Change a swimlane of a Kanban board', effect: { does: 'changes' } },
  move_board_swimlane: { title: 'Move a swimlane of a Kanban board', effect: { does: 'changes' } },
  remove_board_swimlane: { title: 'Remove a swimlane from a Kanban board', effect: { does: 'removes' } },
};
