/* What each function of a reporting tool tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_report: { title: 'Read the report', effect: { does: 'reads', repeatable: true } },
  read_data: {
    title: 'Read the data of the report',
    effect: { does: 'reads', repeatable: true },
    when: 'Use it before you choose a chart, and with a chart to check what that shows.',
  },
  add_chart: {
    title: 'Add a chart',
    effect: { does: 'adds' },
    examples: [
      { kind: 'column', category: 'Region', series: [{ name: 'Load', value: 'Load' }], value_title: 'MW' },
      { kind: 'line', category: 'Hour', series: [{ value: 'Actual' }, { value: 'Forecast' }], legend: 'bottom' },
    ],
  },
  set_chart: {
    title: 'Change a chart',
    effect: { does: 'changes', repeatable: true },
    examples: [{ chart: 'Chart1', kind: 'pie' }],
  },
  add_table: {
    title: 'Add a table',
    effect: { does: 'adds' },
    examples: [
      {
        columns: [
          { header: 'Region', value: 'Region' },
          { header: 'Load (MW)', value: 'Load', format: '#,##0' },
        ],
        group_by: 'Region',
      },
    ],
  },
  set_table: { title: 'Change a table', effect: { does: 'changes', repeatable: true } },
  add_text: { title: 'Add a text', effect: { does: 'adds' } },
  set_text: { title: 'Set what a text says', effect: { does: 'changes', repeatable: true } },
  add_shape: { title: 'Add a line or a frame', effect: { does: 'adds' } },
  set_look: { title: 'Set the look of items', effect: { does: 'changes', repeatable: true } },
  place_item: { title: 'Place or resize an item', effect: { does: 'changes', repeatable: true } },
  arrange_items: { title: 'Line up or order items', effect: { does: 'changes' } },
  duplicate_items: { title: 'Copy items', effect: { does: 'adds' } },
  remove_items: { title: 'Remove items', effect: { does: 'removes' } },
  add_data: {
    title: 'Add data',
    effect: { does: 'adds' },
    examples: [
      {
        name: 'Load',
        fields: [
          { name: 'Region', type: 'text' },
          { name: 'MW', type: 'number' },
        ],
        rows: [
          ['North', '212'],
          ['East', '148'],
        ],
      },
    ],
  },
  set_rows: { title: 'Set the rows of data', effect: { does: 'changes' } },
  rename_field: { title: 'Rename a field', effect: { does: 'changes' } },
  remove_data: { title: 'Remove data', effect: { does: 'removes' } },
  set_page: { title: 'Set the page', effect: { does: 'changes', repeatable: true } },
  set_section: { title: 'Set the height of a section', effect: { does: 'changes', repeatable: true } },
  set_parameter: { title: 'Set a parameter', effect: { does: 'changes', repeatable: true } },
  remove_parameter: { title: 'Remove a parameter', effect: { does: 'removes' } },
};
