/* What the functions of a report's agent read of a report and of what they are given. */
import type { ReportFormat } from '../../format/format';
import type { Args, Doc } from '../agent-args';
import { type Box, type DataSet, type Item, type Report, itemNamed, topOf } from '../../format/report';
import { numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { dataOf, mainSectionOf } from '../../format/compose';
import { nonEmpty } from '../../../../../../core/platform/present';

/** A format, and what a function is given found in a report of it, or said not to be there. */
export class ReportReading {
  readonly format: ReportFormat;
  readonly expressions: ReportFormat['expressions'];
  readonly write: ReportFormat['write'];
  constructor(format: ReportFormat) {
    this.format = format;
    this.expressions = format.expressions;
    this.write = format.write;
  }
  readonly read = (doc: Doc): Report => {
    const report = this.format.read(doc);
    if (report.fault) {
      throw new Error(
        `The file cannot be read: ${report.fault.message} (line ${report.fault.line}). Change it as text first.`,
      );
    }
    return report;
  };

  readonly itemIn = (report: Report, named: string): Item => {
    const item = itemNamed(report, named);
    if (!item) {
      throw new Error(`The report has no item "${named}". read_report lists the key of each.`);
    }
    return item;
  };

  readonly itemsIn = (report: Report, args: Args): Item[] => {
    const named = textsArg(args, 'items');
    if (!named.length) {
      throw new Error('items names one item at least.');
    }
    return named.map(one => this.itemIn(report, one));
  };

  readonly dataIn = (report: Report, named: string | undefined): DataSet | undefined => {
    const data = dataOf(report, nonEmpty(named) ?? '');
    if (named && !data) {
      throw new Error(
        `The report has no data "${named}"${report.data.length ? `, but ${report.data.map(one => one.name).join(', ')}` : ''}. add_data adds some.`,
      );
    }
    return data;
  };

  /* a field by its name alone, or an expression, as the format writes it */
  readonly expressed = (data: DataSet | undefined, value: string, measure?: string): string => {
    const field = data?.fields.find(one => one.name === value);
    const said = !field
      ? value
      : measure
        ? this.expressions.measured(field.name, measure)
        : this.expressions.field(field.name);
    const wrong = this.expressions.wrong(said);
    if (wrong) {
      throw new Error(`"${value}" is not understood: ${wrong} ${this.expressions.about}`);
    }
    return said;
  };

  readonly sectionArg = (report: Report, args: Args): string => {
    const named = textArg(args, 'section', true);
    const found = report.sections.find(one => one.key === named || one.label.toLowerCase() === named.toLowerCase());
    if (named && !found) {
      throw new Error(`The report has no section "${named}", but ${report.sections.map(one => one.key).join(', ')}.`);
    }
    return found?.key ?? mainSectionOf(report);
  };

  /* where something new goes, below what is there unless said otherwise */
  readonly placeArg = (report: Report, args: Args, wide: number, high: number): { section: string; box: Box } => {
    const section = this.sectionArg(report, args);
    const below = topOf(report)
      .filter(one => one.section === section)
      .reduce((most, one) => Math.max(most, one.box.y + one.box.height + 12), 0);
    return {
      section,
      box: {
        x: numberArg(args, 'x') ?? 0,
        y: numberArg(args, 'y') ?? below,
        width: numberArg(args, 'width') ?? wide,
        height: numberArg(args, 'height') ?? high,
      },
    };
  };

  readonly room = (report: Report): number => report.page.width - report.page.left - report.page.right;
}
