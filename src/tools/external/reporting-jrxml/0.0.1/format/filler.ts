/* Fills the bands of a report with the values of a row, as JasperReports does. */
import { type XmlElement, textOf } from '../../../../libraries/library-xml/0.0.1/public';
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
  placedText,
  saidAt,
  textOfValue,
  under,
} from '../../../../libraries/library-report/0.0.1/public';
import { type Where, comesTo } from './evaluate';
import { itemsOf } from './reading/read-items';
import { type Later, MOST_ROWS, type Put, type Strip, onPage, plain, put, said, settled } from './strips';
import { MAIN, heldBy, sheetIn } from './reading/data';
import { Run, parametersOf, sortedRows, steps } from './runs';
import { type TableRow, columnsOf, runOf } from './reading/read';
import { chartPaths } from './reading/dialect';
import { plotted } from './plot';
import {
  KINDS,
  componentOf,
  imagePath,
  itemsIn,
  kindOf,
  numberIn,
  printWhen,
  slotIn,
  textPath,
} from './reading/dialect-items';
import { dressed, patternOf } from './style';
import { pictureIn } from './reading/read-jrxml';
import { isExpression, javaIn } from './expression';

/* Lays the items of a band out in a strip, with the values of the row it is filled for. */
export class Filler {
  readonly problems = new Map<string, string>();
  readonly #keys = new Map<XmlElement, string>();
  readonly #rows = new Map<string, readonly Row[]>();
  /* the rows of the report gone through so far, with what held at each, and what every one will come to */
  readonly seen: Where[] = [];
  #all: readonly Where[] | undefined;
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
      this.#keys.set(one.element, one.key);
    }
  }
  says(item: string, error: unknown): void {
    if (!this.problems.has(item)) {
      this.problems.set(item, said(error));
    }
  }
  #try<T>(item: string, work: () => T, or: T): T {
    try {
      return work();
    } catch (error) {
      this.says(item, error);
      return or;
    }
  }
  /* the rows of a data set; none where they are somewhere else, which the report says of itself */
  rowsOf(name: string, parameters: ReadonlyMap<string, Value>): readonly Row[] {
    let found = this.#rows.get(name);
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
      this.#rows.set(name, found);
    }
    return found;
  }
  /* what a chart or a table goes through: the data set it names, with what it gives that one */
  #run(run: XmlElement | undefined, where: Where): { held: XmlElement; name: string; parameters: Map<string, Value> } {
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
      const { held, name, parameters } = this.#run(run, where);
      return plotted(element, item.chart, where, steps(held, this.rowsOf(name, parameters), parameters), tell);
    }
    const data = under(element, paths.data);
    const set = childOf(data, 'dataset') ?? data;
    const group =
      attributeOf(set ?? element, 'resetType') === 'Group' ? (attributeOf(set ?? element, 'resetGroup') ?? '') : '';
    const time = slotIn(element, 'evaluationTime') ?? 'Now';
    const from = this.began.get(group) ?? 0;
    if (time === 'Report' || !this.seen.length) {
      this.#all ??= steps(this.root, this.rowsOf(MAIN, this.parameters), this.parameters);
      return plotted(element, item.chart, where, this.#all, tell);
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
      const key = this.#keys.get(one) ?? '';
      const moved =
        slotIn(one, 'positionType') === 'Float'
          ? Math.max(0, ...done.filter(before => before.end <= top + 0.5).map(before => before.grown))
          : 0;
      const isShown = this.#try(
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
  static stacked(strips: readonly Strip[]): Put[] {
    return [...strips].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).flatMap(strip => strip.placed);
  }
  /* a value that is worked out now, or once the page, the group or the report is through */
  #timed(element: XmlElement, where: Where, fill: (where: Where) => Placed): Put {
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
  /* one item where it lies: in one strip, or a table in one for each of its rows */
  item(element: XmlElement, key: string, where: Where, box: Box): Strip[] {
    const one = (placed: readonly Put[], height = box.height): Strip[] => [{ y: box.y, height, placed }];
    const lookAt = (at: Where): Placed['look'] =>
      this.#try(
        key,
        () => dressed(this.root, element, at),
        dressed(this.root, { ...element, attributes: [], children: [] }, at),
      );
    const look = lookAt(where);
    const item = this.report.items.get(key);
    switch (kindOf(element)) {
      case 'staticText': {
        const words = under(element, textPath(element));
        return one([placedText(key, plain(element, words ? textOf(words) : ''), box, look, false)]);
      }
      case 'textField': {
        const placed = this.#timed(element, where, at =>
          placedText(
            key,
            this.#try(key, () => this.#words(element, at), '#Error'),
            box,
            at === where ? look : lookAt(at),
            (slotIn(element, 'grows') ?? '').includes('StretchHeight'),
          ),
        );
        return one([placed], placed.box.height);
      }
      case 'frame': {
        const inner = this.flow(itemsIn(element), where, box.height);
        const height = Math.max(box.height, ...inner.map(strip => strip.y + strip.height));
        return one(
          [
            { key, kind: 'box', box: { ...box, height }, look },
            ...Filler.stacked(inner).map(placed => put(placed, box.x, box.y)),
          ],
          height,
        );
      }
      case 'rectangle':
        return one([{ key, kind: 'box', box, look }]);
      case 'ellipse':
        return one([{ key, kind: 'ellipse', box, look }]);
      case 'line': {
        const rises = slotIn(element, 'direction') === 'BottomUp';
        return one([
          {
            key,
            kind: 'line',
            /* a line of one pixel across or down is a straight one */
            box: { ...box, ...(box.height <= 1 ? { height: 0 } : {}), ...(box.width <= 1 ? { width: 0 } : {}) },
            look,
            ...(rises ? { rises } : {}),
          },
        ]);
      }
      case 'image':
        return one([
          this.#timed(element, where, at => {
            const source = this.#try(key, () => this.#picture(element, at), '');
            return { key, kind: 'image', box, look, ...(source ? { source } : {}) };
          }),
        ]);
      case 'chart':
      case 'spiderChart':
        return one([
          this.#timed(element, where, at => {
            const chart = item && this.#try(key, () => this.charted(element, item, at), undefined);
            return chart
              ? { key, kind: 'chart', box, look, chart }
              : { key, kind: 'note', box, look, lines: ['#Error'] };
          }),
        ]);
      case 'table':
        return this.#try(
          key,
          () => this.#table(element, key, where, box, look),
          one([{ key, kind: 'note', box, look, lines: ['#Error'] }]),
        );
      case 'break':
        return [
          { y: box.y, height: 0, placed: [], breaks: attributeOf(element, 'type') === 'Column' ? 'Column' : 'Page' },
        ];
      default:
        return one([
          {
            key,
            kind: 'note',
            box,
            look,
            lines: [`${KINDS[kindOf(element) ?? '']?.[1] ?? 'This'} is not shown in Plicea.`],
          },
        ]);
    }
  }
  #words(element: XmlElement, where: Where): string {
    const value = comesTo(saidAt(element, textPath(element)), where);
    if (value === null) {
      return slotIn(element, 'blankWhenNull') === 'true' ? '' : 'null';
    }
    const pattern = patternOf(this.root, element, where);
    return plain(element, formatted(value, pattern ?? (value instanceof Date ? 'M/d/yy, h:mm a' : '')));
  }
  #picture(element: XmlElement, where: Where): string {
    const source = pictureIn(saidAt(element, imagePath(element)));
    return isExpression(source) ? textOfValue(comesTo(javaIn(source), where)) : source;
  }

  /* a table: its columns, with a row for each row of its data set, and those of its groups between */
  #table(element: XmlElement, key: string, around: Where, box: Box, look: Placed['look']): Strip[] {
    const table = columnsOf(element);
    if (!table) {
      return [];
    }
    const { held, name, parameters } = this.#run(childOf(table.element, 'datasetRun'), around);
    const rows = this.rowsOf(name, parameters);
    const empty = attributeOf(componentOf(element) ?? element, 'whenNoDataType') ?? 'Blank';
    if (!rows.length && empty !== 'AllSectionsNoDetail') {
      return [{ y: box.y, height: box.height, placed: [] }];
    }
    const run = new Run(held, parameters);
    const strips: Array<{ height: number; placed: Put[]; head: boolean }> = [];
    const line = (row: TableRow, where: Where): void => {
      const cells = row.cells.map(cell => {
        const inner = this.flow(itemsIn(cell.cell), where, cell.height);
        const high = Math.max(cell.height, ...inner.map(strip => strip.y + strip.height));
        return { cell, inner, high };
      });
      const grown = Math.max(0, ...cells.map(one => one.high - one.cell.height));
      strips.push({
        height: row.height + grown,
        head: row.part === 'columnHeader',
        placed: cells.flatMap(({ cell, inner }): Put[] => [
          {
            key,
            kind: 'box',
            box: { x: cell.x, y: cell.y, width: cell.width, height: cell.height + grown },
            look: this.#try(key, () => dressed(this.root, cell.cell, where), look),
          },
          ...Filler.stacked(inner).map(one => put(one, cell.x, cell.y)),
        ]),
      });
    };
    const of = (part: TableRow['part'], group = ''): TableRow[] =>
      table.rows.filter(row => row.part === part && row.group === group);
    const all = (some: readonly TableRow[], where: Where): void => {
      some.forEach(row => {
        line(row, where);
      });
    };
    /* what is filled in once a group of the table, or all of it, is through */
    const settle = (is: (later: Later) => boolean, from: number): void => {
      for (let at = from; at < strips.length; at++) {
        const strip = strips[at];
        if (strip?.placed.some(one => one.later && is(one.later))) {
          strips[at] = { ...strip, placed: strip.placed.map(one => settled(one, is, run.kept)) };
        }
      }
    };
    const { groups } = run;
    const began = new Map<string, number>();
    const closed = (from: number): void => {
      for (const group of groups.slice(from).reverse()) {
        all(of('groupFooter', group.name), run.kept);
        settle(later => later.time === 'Group' && later.group === group.name, began.get(group.name) ?? 0);
      }
    };
    run.before(rows[0]);
    all([...of('tableHeader'), ...of('columnHeader')], run.kept);
    rows.forEach((row, at) => {
      const changed = run.changes(row);
      if (changed >= 0 && at) {
        closed(changed);
      }
      run.next(row);
      if (changed >= 0) {
        for (const group of groups.slice(changed)) {
          began.set(group.name, strips.length);
          all(of('groupHeader', group.name), run.kept);
        }
      }
      all(of('detailCell'), run.kept);
    });
    if (rows.length) {
      closed(0);
    }
    all([...of('columnFooter'), ...of('tableFooter')], run.kept);
    settle(() => true, 0);
    let y = box.y;
    const heads = strips.filter(one => one.head);
    let headY = 0;
    const headPlaced = heads.flatMap(one => {
      const own = one.placed.map(placed => put(placed, box.x, headY));
      headY += one.height;
      return own;
    });
    const lastHead = strips.map(one => one.head).lastIndexOf(true);
    return strips.map((strip, at): Strip => {
      const top = y;
      y += strip.height;
      return {
        y: top,
        height: strip.height,
        placed: strip.placed.map(one => put(one, box.x, top)),
        ...(at > lastHead && heads.length ? { heads: headPlaced, headHeight: headY } : {}),
      };
    });
  }
}
