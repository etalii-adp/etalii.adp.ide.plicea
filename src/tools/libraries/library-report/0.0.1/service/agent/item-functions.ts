/* The functions that add, change, place and remove the items of a report. */
import { type ItemChange, ORDERINGS } from '../../format/format';
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, EXPRESSION, ITEM, ITEMS, PLACE, choiceArg, given, saidArg } from '../agent-args';
import type { Box } from '../../format/report';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { LINES, linedUp, putAt } from '../../format/compose';
import { present } from '../../../../../../core/platform/present';
import type { ReportRows } from './rows';

/** The functions of the agent for the items of a report. */
export const itemFunctions = (agent: ReportRows): ReadonlyArray<AgentFunction<Doc>> => [
  fn(
    'add_text',
    `Adds a text: words, or an expression that is worked out. ${agent.expressions.about}`,
    { text: { ...EXPRESSION, minLength: 1, description: 'What it says.' }, ...agent.LOOK, ...PLACE },
    ['text'],
    (doc, args) => {
      const report = agent.read(doc);
      const words = agent.expressed(undefined, textArg(args, 'text'));
      const high = (numberArg(args, 'font_size') ?? 10) * 1.6 * words.split('\n').length;
      const { section, box } = agent.placeArg(report, args, Math.min(240, agent.room(report)), Math.max(16, high));
      const look = Object.fromEntries(
        Object.entries(agent.lookArg(args)).filter(([, value]) => typeof value === 'string'),
      );
      return agent.add(doc, section, { kind: 'text', text: words, look }, box, 'Add text');
    },
  ),
  fn(
    'set_text',
    `Sets what a text, or a cell of a table, says: words, or an expression. ${agent.expressions.about}`,
    { target: ITEM, text: { ...EXPRESSION, description: 'What it says; empty for nothing.' } },
    ['target'],
    (doc, args) => {
      const item = agent.itemIn(agent.read(doc), textArg(args, 'target'));
      if (item.kind !== 'text') {
        throw new Error(
          `"${item.name}" is no text. set_chart sets the titles of a chart, set_table the headers of a table.`,
        );
      }
      const words = agent.expressed(undefined, saidArg(args, 'text') ?? '');
      return agent.made(doc, agent.write.set(doc, [item.key], { text: words }), 'Set text');
    },
  ),
  fn(
    'add_shape',
    'Adds a line or a frame, to set parts of the report apart.',
    {
      shape: {
        type: 'string',
        enum: agent.format.ellipses ? ['line', 'box', 'ellipse'] : ['line', 'box'],
        description: 'What to add; a line with a height of 0 goes across, with a width of 0 down.',
      },
      fill: agent.LOOK.fill,
      line_colour: agent.LOOK.line_colour,
      line_width: agent.LOOK.line_width,
      ...PLACE,
    },
    ['shape'],
    (doc, args) => {
      const report = agent.read(doc);
      const shape = present(choiceArg(args, 'shape', ['line', 'box', 'ellipse'] as const), 'shape');
      const { section, box } = agent.placeArg(
        report,
        args,
        shape === 'line' ? agent.room(report) : 160,
        shape === 'line' ? 0 : 90,
      );
      const now = agent.write.add(doc, section, { kind: shape }, box);
      const look = agent.lookArg(args);
      return agent.made(
        doc,
        Object.keys(look).length ? agent.write.set(now.text, now.keys, look) : now,
        `Add ${shape}`,
      );
    },
  ),
  fn(
    'set_look',
    'Sets what texts, cells of tables and shapes look like: letters, colours, lines, and how a number is written. Only what is given changes. An expression as fill colours the cells of a table by their values.',
    { items: ITEMS, ...agent.LOOK },
    ['items'],
    (doc, args) => {
      const items = agent.itemsIn(agent.read(doc), args);
      const look: ItemChange = agent.lookArg(args);
      if (!Object.keys(look).length) {
        throw new Error('Say what of the look to set.');
      }
      return agent.made(
        doc,
        agent.write.set(
          doc,
          items.map(one => one.key),
          look,
        ),
        'Set look',
      );
    },
  ),
  fn(
    'place_item',
    'Puts an item somewhere, in points from the corner of its section, and sets how large it is. What is not given stays.',
    { target: ITEM, ...PLACE },
    ['target'],
    (doc, args) => {
      const report = agent.read(doc);
      const item = agent.itemIn(report, textArg(args, 'target'));
      if (item.fixed) {
        throw new Error(`"${item.name}" is a cell of a table, which lies where the table puts it.`);
      }
      const box: Box = {
        ...item.box,
        ...given<Box>({
          x: numberArg(args, 'x'),
          y: numberArg(args, 'y'),
          width: numberArg(args, 'width'),
          height: numberArg(args, 'height'),
        }),
      };
      const section = textArg(args, 'section', true) ? agent.sectionArg(report, args) : item.section;
      return agent.made(
        doc,
        { text: agent.write.place(doc, new Map([[item.key, { box, section }]])), keys: [item.key] },
        'Place',
      );
    },
  ),
  fn(
    'arrange_items',
    'Lines items up with each other, gives them the same size or the same room between them, or puts them before or behind the others.',
    {
      items: ITEMS,
      how: {
        type: 'string',
        enum: [...LINES, ...ORDERINGS],
        description:
          'left, centre, right, top, middle or bottom lines them up; across and down put the same room between them; width and height make them as large as the first; front, forward, backward and back order them.',
      },
    },
    ['items', 'how'],
    (doc, args) => {
      const report = agent.read(doc);
      const items = agent.itemsIn(report, args).filter(one => !one.fixed);
      const keys = items.map(one => one.key);
      const how = present(choiceArg(args, 'how', [...LINES, ...ORDERINGS]), 'how');
      const ordering = ORDERINGS.find(one => one === how);
      const line = LINES.find(one => one === how);
      const now = ordering
        ? agent.write.order(doc, keys, ordering)
        : line
          ? putAt(agent.format, doc, linedUp(items, line, agent.room(report)))
          : doc;
      return agent.made(doc, { text: now, keys }, 'Arrange');
    },
  ),
  fn(
    'duplicate_items',
    'Copies items, a little to the right of and below where they are.',
    { items: ITEMS },
    ['items'],
    (doc, args) => {
      const items = agent.itemsIn(agent.read(doc), args);
      const [first] = items;
      const copies = agent.write.copied(
        doc,
        items.map(one => one.key),
      );
      return agent.made(doc, agent.write.pasted(doc, first?.section ?? '', copies, { x: 12, y: 12 }), 'Duplicate');
    },
  ),
  fn('remove_items', 'Takes items off the report.', { items: ITEMS }, ['items'], (doc, args) => {
    const items = agent.itemsIn(agent.read(doc), args);
    const cell = items.find(one => one.fixed);
    if (cell) {
      throw new Error(`"${cell.name}" is a cell of a table. set_table takes a column away.`);
    }
    return agent.changed(
      doc,
      agent.write.remove(
        doc,
        items.map(one => one.key),
      ),
      'Remove',
      `Removed ${items.map(one => one.name).join(', ')}.`,
    );
  }),
];
