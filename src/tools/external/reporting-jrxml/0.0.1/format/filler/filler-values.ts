/* The rows and values a report is filled with. */
import type { XmlElement } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type Box,
  type ChartData,
  type Files,
  type Item,
  type Placed,
  type Report,
  type Row,
  type Value,
  attributeOf,
  childOf,
  childrenOf,
  formatted,
  isTrue,
  saidAt,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { type Where, comesTo } from '../evaluate';
import { itemsOf } from '../reading/read-items';
import { MOST_ROWS, type Put, type Strip, onPage, plain, said } from '../strips';
import { MAIN, heldBy, sheetIn } from '../reading/data';
import { parametersOf, sortedRows, steps } from '../runs';
import { runOf } from '../reading/read';
import { chartPaths } from '../reading/dialect';
import { plotted } from '../plot';
import { numberIn, printWhen, slotIn, textPath } from '../reading/dialect-items';
import { patternOf } from '../style';

/** The rows and values a report is filled with. */
export abstract class FillerValues {
  abstract item(element: XmlElement, key: string, where: Where, box: Box): Strip[];
  readonly problems = new Map<string, string>();
  protected readonly keys = new Map<XmlElement, string>();
  protected readonly rows = new Map<string, readonly Row[]>();
  /* the rows of the report gone through so far, with what held at each, and what every one will come to */
  readonly seen: Where[] = [];
  protected all: readonly Where[] | undefined;
  /* where the group of each name began among the rows */
  readonly began = new Map<string, number>();
  page = 1;
  readonly report: Report;
  readonly root: XmlElement;
  readonly files: Files;
  readonly parameters: ReadonlyMap<string, Value>;
  constructor(report: Report, root: XmlElement, files: Files, parameters: ReadonlyMap<string, Value>) {
    this.report = report;
    this.root = root;
    this.files = files;
    this.parameters = parameters;

    for (const one of itemsOf(root)) {
      this.keys.set(one.element, one.key);
    }
  }
  says(item: string, error: unknown): void {
    if (!this.problems.has(item)) {
      this.problems.set(item, said(error));
    }
  }
  protected try<T>(item: string, work: () => T, or: T): T {
    try {
      return work();
    } catch (error) {
      this.says(item, error);
      return or;
    }
  }
  /* the rows of a data set; none where they are somewhere else, which the report says of itself */
  rowsOf(name: string, parameters: ReadonlyMap<string, Value>): readonly Row[] {
    let found = this.rows.get(name);
    if (!found) {
      const data = this.report.data.find(one => one.name === name);
      const held = heldBy(this.root, name);
      try {
        found =
          data && held ? sortedRows(held, sheetIn(this.root, data, this.files), parameters).slice(0, MOST_ROWS) : [];
      } catch (error) {
        if (data?.kept !== 'query') {
          this.says('', error);
        }
        found = [];
      }
      this.rows.set(name, found);
    }
    return found;
  }
  /* what a chart or a table goes through: the data set it names, with what it gives that one */
  protected run(
    run: XmlElement | undefined,
    where: Where,
  ): { held: XmlElement; name: string; parameters: Map<string, Value> } {
    const name = runOf(run);
    const held = heldBy(this.root, name);
    if (!held) {
      throw new Error(`The report has no data set "${name}".`);
    }
    const given = new Map(
      childrenOf(run, 'datasetParameter').map(
        one =>
          [
            attributeOf(one, 'name') ?? '',
            comesTo(saidAt(one, 'datasetParameterExpression') ?? saidAt(one, 'expression'), where),
          ] as const,
      ),
    );
    return { held, name, parameters: parametersOf(held, given) };
  }
  charted(element: XmlElement, item: Item, where: Where): ChartData | undefined {
    if (!item.chart) {
      return undefined;
    }
    const tell = (message: string): void => {
      this.says(item.key, message);
    };
    const paths = chartPaths(element);
    const run = under(element, paths.run);
    if (run && runOf(run) !== MAIN) {
      const { held, name, parameters } = this.run(run, where);
      return plotted(element, item.chart, where, steps(held, this.rowsOf(name, parameters), parameters), tell);
    }
    const data = under(element, paths.data);
    const set = childOf(data, 'dataset') ?? data;
    const group =
      attributeOf(set ?? element, 'resetType') === 'Group' ? (attributeOf(set ?? element, 'resetGroup') ?? '') : '';
    const time = slotIn(element, 'evaluationTime') ?? 'Now';
    const from = this.began.get(group) ?? 0;
    if (time === 'Report' || !this.seen.length) {
      this.all ??= steps(this.root, this.rowsOf(MAIN, this.parameters), this.parameters);
      return plotted(element, item.chart, where, this.all, tell);
    }
    return plotted(element, item.chart, where, this.seen.slice(from), tell);
  }
  /* the items of a band, a frame or a cell: what floats goes on below what grew */
  flow(items: readonly XmlElement[], where: Where, high: number): Strip[] {
    const all = items
      .map((one, order) => ({ one, order, top: numberIn(one, 'y'), tall: numberIn(one, 'height') }))
      .sort((a, b) => a.top - b.top || a.order - b.order);
    const done: Array<{ end: number; grown: number }> = [];
    const strips: Strip[] = [];
    for (const { one, order, top, tall } of all) {
      const key = this.keys.get(one) ?? '';
      const moved =
        slotIn(one, 'positionType') === 'Float'
          ? Math.max(0, ...done.filter(before => before.end <= top + 0.5).map(before => before.grown))
          : 0;
      const isShown = this.try(
        key,
        () => {
          const when = printWhen(one);
          return !when || isTrue(comesTo(when, where));
        },
        true,
      );
      if (!isShown) {
        done.push({ end: top + tall, grown: 0 });
        continue;
      }
      const own = this.item(one, key, where, {
        x: numberIn(one, 'x'),
        y: top + moved,
        width: numberIn(one, 'width'),
        height: tall,
      });
      const end = Math.max(top + tall + moved, ...own.map(strip => strip.y + strip.height));
      done.push({ end: top + tall, grown: end - top - tall });
      strips.push(...own.map(strip => ({ ...strip, order })));
    }
    /* what is as high as its band grows with it */
    const height = Math.max(high, ...strips.map(strip => strip.y + strip.height));
    return height <= high
      ? strips
      : strips.map(strip => {
          const { one } = all.find(entry => entry.order === strip.order) ?? {};
          const grows = /Height|BandHeight/.test((one && slotIn(one, 'stretchType')) ?? '');
          const [first, ...rest] = strip.placed;
          return grows && first && strip.placed.length === 1
            ? {
                ...strip,
                height: height - strip.y,
                placed: [{ ...first, box: { ...first.box, height: height - strip.y } }, ...rest],
              }
            : strip;
        });
  }
  /* a value that is worked out now, or once the page, the group or the report is through */
  protected timed(element: XmlElement, where: Where, fill: (where: Where) => Placed): Put {
    const time = slotIn(element, 'evaluationTime') ?? 'Now';
    if (time === 'Now' || time === 'Band') {
      return fill(where);
    }
    const page = this.page;
    const now = fill(where);
    return {
      ...now,
      later: {
        time,
        group: slotIn(element, 'evaluationGroup') ?? '',
        page,
        fill: at => {
          const { lines, chart, source } = fill(time === 'Auto' ? onPage(at, page) : at);
          return { ...(lines ? { lines } : {}), ...(chart ? { chart } : {}), ...(source ? { source } : {}) };
        },
      },
    };
  }
  protected words(element: XmlElement, where: Where): string {
    const value = comesTo(saidAt(element, textPath(element)), where);
    if (value === null) {
      return slotIn(element, 'blankWhenNull') === 'true' ? '' : 'null';
    }
    const pattern = patternOf(this.root, element, where);
    return plain(element, formatted(value, pattern ?? (value instanceof Date ? 'M/d/yy, h:mm a' : '')));
  }
}
