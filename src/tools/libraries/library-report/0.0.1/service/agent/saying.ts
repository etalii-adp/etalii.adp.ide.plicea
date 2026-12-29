/* What the agent is told of a report: its items, its data and its problems, in words. */
import { type Edited, type Files, NO_FILES } from '../../format/format';
import type { AgentDone } from '../../../../../../core/platform/service/agent';
import { type Doc, MOST, boxSaid, round, saidOf } from '../agent-args';
import { type ChartSaid, type DataSet, type Item, type Report, type TableSaid, topOf } from '../../format/report';
import { kindSaid } from '../../chart/kinds';
import { rowsSaid } from '../../chart/draw';
import { ReportReading } from './reading';

/** A format, with what is said of a report and of a change to it. */
export class ReportSaying extends ReportReading {
  readonly chartSaid = (chart: ChartSaid): string =>
    [
      `${kindSaid(chart.kind).label} chart (${chart.kind}) of ${chart.data || 'no data'}`,
      chart.title && `title ${JSON.stringify(chart.title)}`,
      chart.category && `category ${chart.category}`,
      chart.group && `split by ${chart.group}`,
      `series ${chart.series
        .map(
          one =>
            `${JSON.stringify(one.name)}: ${Object.entries(one.values)
              .map(([slot, value]) => `${slot} ${value}`)
              .join(', ')}`,
        )
        .join('; ')}`,
      (chart.min || chart.max) && `from ${chart.min || 'auto'} to ${chart.max || 'auto'}`,
      chart.legend !== 'none' && `legend ${chart.legend}`,
    ]
      .filter(Boolean)
      .join(', ');

  readonly tableSaid = (table: TableSaid): string =>
    `table of ${table.data || 'no data'}, columns ${table.columns
      .map(
        (one, at) =>
          `${at + 1}. ${JSON.stringify(one.header)} = ${one.value}${one.total ? ` (total ${one.total})` : ''}`,
      )
      .join('; ')}${table.group ? `, grouped by ${table.group}${table.summary ? ' (only the groups)' : ''}` : ''}`;

  readonly itemSaid = (item: Item): string => {
    const what = item.chart
      ? this.chartSaid(item.chart)
      : item.table
        ? this.tableSaid(item.table)
        : item.kind === 'text'
          ? `text ${JSON.stringify(item.text ?? '')}`
          : item.what.toLowerCase();
    const look = Object.entries(item.look).map(([property, value]) => `${property} ${String(value)}`);
    return `${item.key}${item.name && item.name !== item.key ? ` "${item.name}"` : ''}: ${what}, ${boxSaid(item.box)}${look.length ? `, ${look.join(', ')}` : ''}`;
  };

  readonly dataSaid = (data: DataSet): string => {
    const kept = {
      rows: `${data.sheet?.rows.length ?? 0} rows kept in the report`,
      file: `read from ${data.file?.path ?? 'a file'} beside the report`,
      query: `asked of a server (${data.query?.language ?? 'query'})${data.sheet ? `, with ${data.sheet.rows.length} sample rows` : ', without sample rows'}`,
    }[data.kept];
    return `${data.name}: ${data.fields.map(one => `${one.name} (${one.type})`).join(', ') || 'no fields'}; ${kept}`;
  };

  readonly describe = (doc: Doc): string => {
    const report = this.format.read(doc);
    if (report.fault) {
      return `The file cannot be read: ${report.fault.message} (line ${report.fault.line}). Change it as text first.`;
    }
    const { page } = report;
    const lines: string[] = [];
    let left = MOST;
    const list = (items: readonly Item[], indent: string): void => {
      for (const one of items) {
        if (left-- > 0) {
          lines.push(`${indent}- ${this.itemSaid(one)}`);
        }
        list(
          [...report.items.values()].filter(own => own.within === one.key),
          `${indent}  `,
        );
      }
    };
    for (const section of report.sections) {
      const own = topOf(report).filter(one => one.section === section.key);
      if (!section.offered || own.length) {
        lines.push(`Section ${section.key} (${section.label}), ${round(section.height)} high:`);
        list(own, '');
      }
    }
    const free = report.sections.filter(one => one.offered).map(one => one.key);
    return [
      `A ${this.format.noun}${report.title ? `, ${JSON.stringify(report.title)}` : ''}. Its pages are ${round(page.width)} × ${round(page.height)} points, with ${round(this.room(report))} between the left and the right margin; items are placed from the corner of their section.`,
      ...lines,
      ...(left < 0 ? [`and ${-left} more items.`] : []),
      ...(free.length ? [`Sections it can get: ${free.join(', ')}.`] : []),
      report.data.length ? 'Data:' : 'It has no data yet.',
      ...report.data.map(one => `- ${this.dataSaid(one)}`),
      ...(report.parameters.length
        ? ['Parameters:', ...report.parameters.map(one => `- ${one.name} (${one.type}) = ${one.value || 'nothing'}`)]
        : []),
      ...(report.findings.length
        ? [
            'Problems:',
            ...report.findings.slice(0, 20).map(one => `- ${one.severity}: ${one.message} (line ${one.line})`),
          ]
        : []),
    ].join('\n');
  };

  /* what a chart shows once it is worked out, or why it shows nothing */
  readonly shown = (report: Report, item: Item, files: Files): string => {
    if (!item.chart) {
      return '';
    }
    try {
      const data = this.format.chartOf(report, item, files);
      if (data.message) {
        return `It shows nothing: ${data.message}`;
      }
      const rows = rowsSaid(data);
      return rows.length
        ? `It shows: ${rows.slice(0, 12).join('; ')}${rows.length > 12 ? '; and more' : ''}.`
        : 'It shows nothing yet.';
    } catch (error) {
      return `It shows nothing: ${saidOf(error)}`;
    }
  };

  /* the text after a change, and what is said of it: what it did, and what is wrong now that was not before */
  readonly changed = (doc: Doc, now: Doc, label: string, what: string): AgentDone<Doc> => {
    const before = new Set(this.format.read(doc).findings.map(one => one.message));
    const after = this.format.read(now);
    if (after.fault) {
      throw new Error(`The report could not be read after that: ${after.fault.message}`);
    }
    const problems = after.findings.filter(one => !before.has(one.message)).map(one => one.message);
    return { document: now, label, said: problems.length ? `${what} Problems now: ${problems.join(' ')}` : what };
  };

  readonly made = (doc: Doc, now: Edited, label: string, files: Files = NO_FILES): AgentDone<Doc> => {
    const report = this.format.read(now.text);
    const items = now.keys.flatMap(key => report.items.get(key) ?? []);
    return this.changed(
      doc,
      now.text,
      label,
      items.map(one => [this.itemSaid(one) + '.', this.shown(report, one, files)].filter(Boolean).join(' ')).join('\n'),
    );
  };
}
