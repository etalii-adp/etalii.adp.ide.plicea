/* The functions that read a report, and those that add and change its charts and its tables. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, ITEM, MOST_ROWS, PLACE, choiceArg, flagArg, given, saidArg, text } from '../agent-args';
import type { ChartSaid, TableSaid } from '../../format/report';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { EXAMPLE, EXAMPLE_DATA, asKind, newChart, newTable } from '../../format/compose';
import { rowsSaid } from '../../chart/draw';
import { csvOf } from '../../format/data';
import { present } from '../../../../../../core/platform/present';
import type { ReportRows } from './rows';

/** The functions of the agent that read a report, and those for its charts and tables. */
export const chartFunctions = (agent: ReportRows): ReadonlyArray<AgentFunction<Doc>> => [
  fn(
    'read_report',
    'Reads the report: its page, its sections with the items on them by their keys, its data and its parameters, and what is wrong in it.',
    {},
    [],
    doc => ({ said: agent.describe(doc) }),
  ),
  agent.reading(
    'read_data',
    'Reads the rows of a data set of the report as CSV, or, with a chart, what that shows, worked out from the data.',
    {
      data: text('The data, by its name; the first of the report where not given.', 200),
      chart: text('A chart, by its key or its name, to read what it shows instead.', 200),
      from: { type: 'integer', minimum: 1, description: 'The first row to read; 1 where not given.' },
    },
    [],
    (doc, args, files) => {
      const report = agent.read(doc);
      const chart = textArg(args, 'chart', true);
      if (chart) {
        const item = agent.itemIn(report, chart);
        if (!item.chart) {
          throw new Error(`"${chart}" is no chart.`);
        }
        const data = agent.format.chartOf(report, item, files);
        return {
          said: data.message
            ? `It shows nothing: ${data.message}`
            : rowsSaid(data).slice(0, MOST_ROWS).join('\n') || 'It shows nothing.',
        };
      }
      const data = agent.dataIn(report, textArg(args, 'data', true));
      if (!data) {
        return { said: 'The report has no data yet. add_data adds some.' };
      }
      const sheet = data.sheet ?? agent.format.rows(report, data, files);
      const from = (numberArg(args, 'from', true) ?? 1) - 1;
      const rows = sheet.rows.slice(from, from + MOST_ROWS);
      const more = sheet.rows.length - from - rows.length;
      return {
        said: `${agent.dataSaid(data)}\n${csvOf({ fields: sheet.fields, rows })}${more > 0 ? `\n(${more} more rows; read on from ${from + rows.length + 1})` : ''}`,
      };
    },
  ),
  agent.reading(
    'add_chart',
    `Adds a chart of the data of the report. With only a kind it chooses the fields itself; the answer says what it shows. A report without data gets a small example. ${agent.expressions.about}`,
    { kind: agent.KIND, data: agent.DATA, ...agent.CHART, ...PLACE },
    ['kind'],
    (doc, args, files) => {
      const kind = present(choiceArg(args, 'kind', agent.format.charts), 'kind');
      const text = agent.read(doc).data.some(one => one.fields.length)
        ? doc
        : agent.write.rows(doc, EXAMPLE_DATA, EXAMPLE);
      const report = agent.read(text);
      const data = agent.dataIn(report, textArg(args, 'data', true));
      const fresh = newChart(agent.format, data, kind);
      const own = agent.chartArgs(args, data, kind);
      const several = (own.series?.length ?? 0) > 1 || !!own.group;
      const chart: ChartSaid = {
        ...fresh,
        ...(own.series || own.category ? { title: '' } : {}),
        ...(several ? { legend: 'bottom' } : {}),
        ...own,
      };
      const { section, box } = agent.placeArg(report, args, Math.min(360, agent.room(report)), 220);
      const done = agent.write.add(text, section, { kind: 'chart', chart }, box);
      return agent.made(doc, done, 'Add chart', files);
    },
  ),
  agent.reading(
    'set_chart',
    `Changes a chart: its kind, its data, what it shows, its titles, its legend, its scale and its colours. Only what is given changes. ${agent.expressions.about}`,
    {
      chart: ITEM,
      kind: { ...agent.KIND, description: `The kind it becomes: ${agent.format.charts.join(', ')}.` },
      data: agent.DATA,
      ...agent.CHART,
    },
    ['chart'],
    (doc, args, files) => {
      const report = agent.read(doc);
      const item = agent.itemIn(report, textArg(args, 'chart'));
      if (!item.chart) {
        throw new Error(`"${item.name}" is no chart.`);
      }
      const kind = choiceArg(args, 'kind', agent.format.charts);
      const named = textArg(args, 'data', true);
      const data = agent.dataIn(report, named || item.chart.data || undefined);
      const next: Partial<ChartSaid> = {
        ...(kind && kind !== item.chart.kind ? asKind(agent.format, report, item.chart, kind) : {}),
        ...(named ? { data: data?.name ?? '' } : {}),
        ...agent.chartArgs(args, data, kind ?? item.chart.kind),
      };
      if (!Object.keys(next).length) {
        throw new Error('Say what of the chart to change.');
      }
      return agent.made(doc, { text: agent.write.chart(doc, item.key, next), keys: [item.key] }, 'Change chart', files);
    },
  ),
  fn(
    'add_table',
    `Adds a table with a row for each row of the data. With no columns it takes the fields of the data. Every column can have a total below it. ${agent.expressions.about}`,
    { data: agent.DATA, columns: agent.COLUMNS, ...agent.GROUP, ...PLACE },
    [],
    (doc, args) => {
      const text = agent.read(doc).data.some(one => one.fields.length)
        ? doc
        : agent.write.rows(doc, EXAMPLE_DATA, EXAMPLE);
      const report = agent.read(text);
      const data = agent.dataIn(report, textArg(args, 'data', true));
      const wide = numberArg(args, 'width') ?? agent.room(report);
      const fresh = newTable(agent.format, data, wide);
      const columns = agent.columnsArg(args, data, wide) ?? fresh.columns;
      const group = saidArg(args, 'group_by');
      const table: TableSaid = {
        data: fresh.data,
        columns,
        group: group ? agent.expressed(data, group) : '',
        summary: flagArg(args, 'only_groups') ?? false,
      };
      const { section, box } = agent.placeArg(report, args, wide, 54);
      const width = columns.reduce((all, one) => all + one.width, 0);
      return agent.made(doc, agent.write.add(text, section, { kind: 'table', table }, { ...box, width }), 'Add table');
    },
  ),
  fn(
    'set_table',
    'Changes a table: its data, all its columns, and what its rows are gathered by. Only what is given changes; columns replaces them all, so give the ones that stay too.',
    { table: ITEM, data: agent.DATA, columns: agent.COLUMNS, ...agent.GROUP },
    ['table'],
    (doc, args) => {
      const report = agent.read(doc);
      const item = agent.itemIn(report, textArg(args, 'table'));
      if (!item.table) {
        throw new Error(
          item.kind === 'table'
            ? `"${item.name}" is not made of plain columns, so only its cells can be changed, with set_text and set_look.`
            : `"${item.name}" is no table.`,
        );
      }
      const named = textArg(args, 'data', true);
      const data = agent.dataIn(report, named || item.table.data || undefined);
      const group = saidArg(args, 'group_by');
      const next = given<TableSaid>({
        data: named ? data?.name : undefined,
        columns: agent.columnsArg(args, data, item.box.width),
        group: group && agent.expressed(data, group),
        summary: group === '' ? false : flagArg(args, 'only_groups'),
      });
      if (!Object.keys(next).length) {
        throw new Error('Say what of the table to change.');
      }
      return agent.made(doc, { text: agent.write.table(doc, item.key, next), keys: [item.key] }, 'Change table');
    },
  ),
];
