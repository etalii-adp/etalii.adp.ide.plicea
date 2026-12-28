/* The functions for the data, the page, the sections and the parameters of a report. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, TYPES, choiceArg, flagArg, given, round, saidArg, size, text } from '../agent-args';
import type { Report } from '../../format/report';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import type { ReportRows } from './rows';

/** The functions of the agent for what a report is made of beside its items. */
export const dataFunctions = (agent: ReportRows): ReadonlyArray<AgentFunction<Doc>> => [
  fn(
    'add_data',
    'Adds a data set to the report, whose rows are kept in it, which its charts and tables show.',
    {
      name: { ...text('What it is called: letters, digits and _.', 100), minLength: 1 },
      fields: agent.FIELDS,
      rows: agent.ROWS,
    },
    ['name', 'fields', 'rows'],
    (doc, args) => {
      const named = textArg(args, 'name');
      if (agent.read(doc).data.some(one => one.name === named)) {
        throw new Error(`The report has data "${named}" already. set_rows changes its rows.`);
      }
      const sheet = agent.sheetArg(args, undefined);
      const now = agent.write.rows(doc, named, sheet);
      return agent.changed(
        doc,
        now,
        'Add data',
        `Added ${agent.dataSaid(
          present(
            agent.read(now).data.find(one => one.name === named),
            'the data',
          ),
        )}.`,
      );
    },
  ),
  fn(
    'set_rows',
    'Puts other rows in a data set of the report, or adds rows to it. With fields it gets those fields; without, the rows are of the fields it has.',
    {
      data: text('The data, by its name.', 200),
      rows: agent.ROWS,
      fields: agent.FIELDS,
      add: {
        type: 'boolean',
        description: 'Whether the rows are added after those that are there, rather than put in their place.',
      },
    },
    ['data', 'rows'],
    (doc, args) => {
      const data = present(agent.dataIn(agent.read(doc), textArg(args, 'data')), 'the data');
      if (data.kept === 'file') {
        throw new Error(
          `The rows of "${data.name}" are read from ${data.file?.path ?? 'a file'} beside the report. Change that file instead.`,
        );
      }
      const adds = flagArg(args, 'add') === true;
      if (adds && args.fields !== undefined) {
        throw new Error('Rows that are added are of the fields the data has: leave fields out.');
      }
      const sheet = agent.sheetArg(args, data);
      const now = agent.write.rows(
        doc,
        data.name,
        adds ? { ...sheet, rows: [...(data.sheet?.rows ?? []), ...sheet.rows] } : sheet,
      );
      return agent.changed(
        doc,
        now,
        'Set rows',
        `Now ${agent.dataSaid(
          present(
            agent.read(now).data.find(one => one.name === data.name),
            'the data',
          ),
        )}.`,
      );
    },
  ),
  fn(
    'rename_field',
    'Gives a field of a data set another name, in every expression that asks for it as well.',
    {
      data: text('The data, by its name.', 200),
      field: text('The field, by its name.', 200),
      to: { ...text('Its new name.', 200), minLength: 1 },
    },
    ['data', 'field', 'to'],
    (doc, args) => {
      const data = present(agent.dataIn(agent.read(doc), textArg(args, 'data')), 'the data');
      const [from, to] = [textArg(args, 'field'), textArg(args, 'to')];
      if (!data.fields.some(one => one.name === from)) {
        throw new Error(`"${data.name}" has no field "${from}", but ${data.fields.map(one => one.name).join(', ')}.`);
      }
      return agent.changed(
        doc,
        agent.write.renameField(doc, data.name, from, to),
        'Rename field',
        `${from} is now ${to}.`,
      );
    },
  ),
  fn(
    'remove_data',
    'Takes a data set out of the report. What shows it shows nothing afterwards.',
    { data: text('The data, by its name.', 200) },
    ['data'],
    (doc, args) => {
      const data = present(agent.dataIn(agent.read(doc), textArg(args, 'data')), 'the data');
      return agent.changed(doc, agent.write.removeData(doc, data.name), 'Remove data', `Removed ${data.name}.`);
    },
  ),
  fn(
    'set_page',
    'Sets the page of the report, in points: A4 is 595 × 842, Letter 612 × 792. What is not given stays.',
    {
      width: size('How wide the page is.'),
      height: size('How high the page is.'),
      left: size('The room at its left.'),
      right: size('The room at its right.'),
      top: size('The room at its top.'),
      bottom: size('The room at its bottom.'),
      about: text('What the report is about, in a sentence; empty for nothing.', 2000),
    },
    [],
    (doc, args) => {
      const report = agent.read(doc);
      const page = given<Report['page']>({
        width: numberArg(args, 'width'),
        height: numberArg(args, 'height'),
        left: numberArg(args, 'left'),
        right: numberArg(args, 'right'),
        top: numberArg(args, 'top'),
        bottom: numberArg(args, 'bottom'),
      });
      const next = { ...report.page, ...page };
      if (next.width - next.left - next.right < 36 || next.height - next.top - next.bottom < 36) {
        throw new Error('That leaves no room between the margins.');
      }
      const about = saidArg(args, 'about');
      const sized = Object.keys(page).length ? agent.write.page(doc, page) : doc;
      const now = about === undefined ? sized : agent.write.about(sized, about);
      return agent.changed(
        doc,
        now,
        'Set page',
        `Its pages are ${round(next.width)} × ${round(next.height)} points, with ${round(next.width - next.left - next.right)} between the margins.`,
      );
    },
  ),
  fn(
    'set_section',
    'Sets how high a section of the report is, in points; 0 takes it away with what is on it. A section that is not there yet is added.',
    { section: text('The section, by its key as read_report lists it.', 200), height: size('How high it is.') },
    ['section', 'height'],
    (doc, args) => {
      const key = agent.sectionArg(agent.read(doc), args);
      const high = numberArg(args, 'height') ?? 0;
      return agent.changed(
        doc,
        agent.write.section(doc, key, high),
        'Set section',
        high ? `${key} is ${round(high)} high.` : `Took ${key} away.`,
      );
    },
  ),
  fn(
    'set_parameter',
    'Adds a parameter to the report, which whoever makes the report fills in and expressions ask for, or changes one.',
    {
      name: { ...text('What it is called: letters, digits and _.', 100), minLength: 1 },
      type: { type: 'string', enum: TYPES, description: 'What it holds; a text where not given.' },
      prompt: text('What a person is asked.', 400),
      value: text('Its value where nobody gives one: a text, a number, a date, or an expression.', 4000),
    },
    ['name'],
    (doc, args) => {
      agent.read(doc);
      const named = textArg(args, 'name');
      if (!/^[A-Za-z_]\w*$/.test(named)) {
        throw new Error(
          `"${named}" is no name of a parameter: it is made of letters, digits and _, and starts with a letter.`,
        );
      }
      const now = agent.write.parameter(
        doc,
        named,
        given({
          name: undefined as string | undefined,
          type: choiceArg(args, 'type', TYPES),
          prompt: saidArg(args, 'prompt'),
          value: saidArg(args, 'value'),
        }),
      );
      return agent.changed(doc, now, 'Set parameter', `${named} is a parameter of the report.`);
    },
  ),
  fn(
    'remove_parameter',
    'Takes a parameter out of the report.',
    { parameter: text('The parameter, by its name.', 100) },
    ['parameter'],
    (doc, args) => {
      const named = textArg(args, 'parameter');
      if (!agent.read(doc).parameters.some(one => one.name === named)) {
        throw new Error(`The report has no parameter "${named}".`);
      }
      return agent.changed(doc, agent.write.parameter(doc, named, null), 'Remove parameter', `Removed ${named}.`);
    },
  ),
];
