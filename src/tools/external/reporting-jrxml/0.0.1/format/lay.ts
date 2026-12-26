/* A report laid out on its pages, with its data in it, the way JasperReports fills one: a title, then the header of a
   page and of its columns, a band for every row with those of the groups around it, and the footers and the summary; a
   band that does not fit goes to the next column or the next page. What is worked out at the end of the page, the group
   or the report is filled in there. What cannot be worked out shows as #Error and is said. */
import {
  attributeOf,
  childOf,
  childrenOf,
  formatted,
  isTrue,
  placedText,
  saidAt,
  shifted,
  textOfValue,
  under,
  type Box,
  type ChartData,
  type Files,
  type Item,
  type Laid,
  type Placed,
  type Report,
  type Row,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import { readXml, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { heldBy, MAIN, parametersOf, Run, sheetIn, sortedRows, steps } from './data';
import {
  bandOf,
  chartPaths,
  componentOf,
  imagePath,
  itemsIn,
  kindOf,
  KINDS,
  numberIn,
  printWhen,
  slotIn,
  textPath,
} from './dialect';
import { comesTo, type Where } from './evaluate';
import { plotted } from './plot';
import { columnsOf, itemsOf, pictureIn, runOf, type TableRow } from './read';
import { isExpression, javaIn } from './expression';
import { dressed, patternOf } from './style';

const MOST_PAGES = 200;
const MOST_ROWS = 5000;

/* something placed that is filled in later: when, for which group, and what it is then */
interface Later {
  readonly time: string;
  readonly group: string;
  readonly page: number;
  readonly fill: (where: Where) => Partial<Placed>;
}
type Put = Placed & { readonly later?: Later };
/* what stays together on a page: where it is from the top of its band, and what it places from there */
interface Strip {
  readonly y: number;
  readonly height: number;
  readonly placed: readonly Put[];
  /* what is placed again above it where it starts a page */
  readonly heads?: readonly Put[];
  readonly headHeight?: number;
  readonly breaks?: 'Page' | 'Column';
  readonly order?: number;
}
const put = (one: Put, x: number, y: number): Put => {
  const moved = shifted(one, x, y);
  return one.later ? { ...moved, later: one.later } : moved;
};
/* the numbers of a page are those of that page, whenever they are filled in */
const onPage = (where: Where, page: number): Where => ({
  ...where,
  variables: new Map([...where.variables, ['PAGE_NUMBER', page]]),
});
const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));

class Filler {
  readonly problems = new Map<string, string>();
  readonly #keys = new Map<XmlElement, string>();
  readonly #rows = new Map<string, readonly Row[]>();
  /* the rows of the report gone through so far, with what held at each, and what every one will come to */
  readonly seen: Where[] = [];
  #all: readonly Where[] | undefined;
  /* where the group of each name began among the rows */
  readonly began = new Map<string, number>();
  page = 1;
  constructor(
    readonly report: Report,
    readonly root: XmlElement,
    readonly files: Files,
    readonly parameters: ReadonlyMap<string, Value>,
  ) {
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
    const tell = (message: string): void => this.says(item.key, message);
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
/* the words of a text written with marks, without the marks */
const plain = (element: XmlElement, words: string): string => {
  const markup = attributeOf(under(element, 'textElement') ?? element, 'markup') ?? 'none';
  return markup === 'none' ? words : words.replace(/<br\s*\/?>/gi, '\n').replace(/<[^<>]*>/g, '');
};
function settled(one: Put, is: (later: Later) => boolean, where: Where): Put {
  const { later, ...rest } = one;
  return later && is(later) ? { ...rest, ...later.fill(where) } : one;
}

/* the pages of a report while they are filled: where on the page and in which of its columns the next band goes */
class Pages {
  readonly pages: Put[][] = [];
  y = 0;
  column = 0;
  cut = false;
  readonly #run: Run;
  readonly #wide: number;
  readonly #columns: number;
  #columnTop = 0;
  constructor(
    readonly filler: Filler,
    readonly root: XmlElement,
    readonly report: Report,
    run: Run,
  ) {
    this.#run = run;
    const said = (name: string, or: number): number => Number(attributeOf(root, name) ?? or) || or;
    this.#columns = Math.max(1, said('columnCount', 1));
    this.#wide =
      said('columnWidth', report.page.width - report.page.left - report.page.right) +
      (Number(attributeOf(root, 'columnSpacing')) || 0);
  }
  /* the groups whose headers stand again on every page, once they have begun */
  open: string[] = [];
  #high(key: string): number {
    const band = bandOf(this.root, key);
    return band && this.#isShown(band) ? Number(attributeOf(band, 'height')) || 0 : 0;
  }
  #isShown(band: XmlElement): boolean {
    const when = saidAt(band, 'printWhenExpression');
    try {
      return !when || isTrue(comesTo(when, this.#run.where));
    } catch (error) {
      this.filler.says('', error);
      return true;
    }
  }
  get #bottom(): number {
    const { page } = this.report;
    return page.height - page.bottom - this.#high('pageFooter') - this.#high('columnFooter');
  }
  #put(placed: readonly Put[], y: number, x = this.report.page.left + this.column * this.#wide): void {
    this.pages.at(-1)?.push(...placed.map(one => put(one, x, y)));
  }
  /* a band where the page has a fixed place for it */
  fixed(key: string, y: number): number {
    const band = bandOf(this.root, key);
    if (!band || !this.#isShown(band)) {
      return 0;
    }
    const high = Number(attributeOf(band, 'height')) || 0;
    const strips = this.filler.flow(itemsIn(band), this.#run.kept, high);
    this.#put(Filler.stacked(strips), y);
    return Math.max(high, ...strips.map(one => one.y + one.height));
  }
  start(isFirst: boolean): void {
    const { page } = this.report;
    this.pages.push([]);
    this.filler.page = this.pages.length;
    this.#run.set('PAGE_NUMBER', this.pages.length);
    this.#run.set('COLUMN_NUMBER', 1);
    this.column = 0;
    this.fixed('background', page.top);
    this.y = page.top;
    if (isFirst) {
      this.band('title');
      if (this.#flag('isTitleNewPage', 'titleNewPage')) {
        this.end(false);
        this.pages.push([]);
        this.filler.page = this.pages.length;
        this.#run.set('PAGE_NUMBER', this.pages.length);
        this.y = page.top;
      }
    }
    this.y += this.fixed('pageHeader', this.y);
    this.#columnTop = this.y;
    this.y += this.fixed('columnHeader', this.y);
  }
  #flag(six: string, seven: string): boolean {
    return (attributeOf(this.root, six) ?? attributeOf(this.root, seven)) === 'true';
  }
  /* the end of a page: its footers, and what waited for all of it */
  end(isLast: boolean): void {
    const { page } = this.report;
    const last = isLast && bandOf(this.root, 'lastPageFooter') ? 'lastPageFooter' : 'pageFooter';
    const foot = page.height - page.bottom - this.#high(last);
    this.#footer(foot);
    this.column = 0;
    this.fixed(last, foot);
    const at = this.pages.length - 1;
    this.pages[at] = (this.pages[at] ?? []).map(one =>
      settled(one, later => later.time === 'Page' || later.time === 'Column', this.#run.kept),
    );
  }
  #footer(foot = this.report.page.height - this.report.page.bottom - this.#high('pageFooter')): void {
    this.fixed('columnFooter', foot - this.#high('columnFooter'));
  }
  /* the next column, or the next page after the last one */
  next(pageToo = false): void {
    if (this.column + 1 < this.#columns && !pageToo) {
      this.#footer();
      this.column++;
      this.#run.set('COLUMN_NUMBER', this.column + 1);
      this.#run.anew('Column');
      this.y = this.#columnTop;
      this.y += this.fixed('columnHeader', this.y);
      return;
    }
    if (this.pages.length >= MOST_PAGES) {
      this.cut = true;
      return;
    }
    this.end(false);
    this.#run.anew('Page');
    this.start(false);
    for (const key of this.open) {
      this.band(key);
    }
  }
  /* a band after what is there; one with a table in it goes on over as many pages as that takes */
  band(key: string, room = 0): void {
    const band = bandOf(this.root, key);
    if (!band || this.cut || !this.#isShown(band)) {
      return;
    }
    const high = Number(attributeOf(band, 'height')) || 0;
    const strips = this.filler.flow(itemsIn(band), this.#run.kept, high);
    const whole = Math.max(high, ...strips.map(one => one.y + one.height));
    const goesOn = strips.some(one => one.heads ?? one.breaks);
    const full = this.#bottom - this.#columnTop;
    if (!goesOn && this.y + Math.max(whole, room) > this.#bottom + 0.5 && whole <= full && this.pages.at(-1)?.length) {
      const page = this.pages.length;
      this.next();
      if (this.pages.length !== page || this.column) {
        /* a new page has other numbers: the band is filled anew there */
        this.#bandAt(this.filler.flow(itemsIn(band), this.#run.kept, high), high);
        return;
      }
    }
    this.#bandAt(strips, whole, goesOn);
  }
  #bandAt(strips: readonly Strip[], whole: number, goesOn = false): void {
    let from = 0;
    let extra = 0;
    let top = this.y;
    let end = this.y;
    for (const strip of [...strips].sort((a, b) => a.y - b.y)) {
      const at = top + strip.y - from + extra;
      const isOver = at + strip.height > this.#bottom + 0.5 && at > this.#columnTop + 1 && goesOn;
      if (isOver || strip.breaks) {
        this.next(strip.breaks === 'Page');
        if (this.cut) {
          return;
        }
        top = this.y;
        from = strip.y;
        extra = 0;
        if (strip.heads) {
          this.#put(strip.heads, top);
          extra = strip.headHeight ?? 0;
        }
        end = top + extra;
      }
      this.#put(strip.placed, top + extra - from);
      end = Math.max(end, top + strip.y - from + extra + strip.height);
    }
    this.y = Math.max(end, from ? end : top + whole);
  }
  settle(is: (later: Later) => boolean, from = 0): void {
    for (let at = from; at < this.pages.length; at++) {
      this.pages[at] = (this.pages[at] ?? []).map(one => settled(one, is, this.#run.kept));
    }
  }
}
const groupBands = (root: XmlElement, part: string, group: string): string[] => {
  const keys: string[] = [];
  for (let at = 0; bandOf(root, `${part}:${group}/${at}`); at++) {
    keys.push(`${part}:${group}/${at}`);
  }
  return keys;
};
/** A report laid out on its pages. */
export function layJrxml(report: Report, files: Files): Laid {
  const { root } = readXml(report.text);
  if (report.fault || !root) {
    return { pages: [], problems: [], cut: false };
  }
  const parameters = parametersOf(root);
  const filler = new Filler(report, root, files, parameters);
  const run = new Run(root, parameters);
  const pages = new Pages(filler, root, report, run);
  const rows = filler.rowsOf(MAIN, parameters);
  const type = attributeOf(root, 'whenNoDataType') ?? 'NoPages';
  run.before(rows[0]);
  if (!rows.length && type === 'NoDataSection' && bandOf(root, 'noData')) {
    pages.pages.push([]);
    pages.y = report.page.top;
    pages.fixed('noData', pages.y);
  } else {
    pages.start(true);
    fillRows(pages, filler, run, root, rows);
    if (attributeOf(root, 'isSummaryNewPage') === 'true' || attributeOf(root, 'summaryNewPage') === 'true') {
      pages.next(true);
    }
    pages.open = [];
    pages.band('summary');
    pages.end(true);
  }
  pages.settle(() => true);
  return {
    pages: pages.pages.map(placed => ({
      width: report.page.width,
      height: report.page.height,
      placed: placed.map(({ later: _, ...one }) => one),
    })),
    problems: [...filler.problems].map(([item, message]) => ({ item, message })),
    cut: pages.cut,
  };
}
function fillRows(pages: Pages, filler: Filler, run: Run, root: XmlElement, rows: readonly Row[]): void {
  const { groups } = run;
  const details = childrenOf(childOf(root, 'detail'), 'band').map((_, at) => `detail:${at}`);
  const onPageOf = new Map<string, number>();
  const closed = (from: number): void => {
    for (const group of groups.slice(from).reverse()) {
      pages.open = pages.open.filter(key => !key.startsWith(`groupHeader:${group.name}/`));
      groupBands(root, 'groupFooter', group.name).forEach(key => {
        pages.band(key);
      });
      pages.settle(later => later.time === 'Group' && later.group === group.name, onPageOf.get(group.name) ?? 0);
    }
  };
  const flag = (element: XmlElement, six: string, seven: string): boolean =>
    (attributeOf(element, six) ?? attributeOf(element, seven)) === 'true';
  for (const [at, row] of rows.entries()) {
    if (pages.cut) {
      return;
    }
    let changed: number;
    try {
      changed = run.changes(row);
      if (changed >= 0 && at) {
        closed(changed);
      }
      run.next(row);
    } catch (error) {
      filler.says('', error);
      return;
    }
    filler.seen.push(run.kept);
    if (changed >= 0) {
      for (const group of groups.slice(changed)) {
        filler.began.set(group.name, at);
        if (at && flag(group.element, 'isStartNewPage', 'startNewPage')) {
          pages.next(true);
        } else if (at && flag(group.element, 'isStartNewColumn', 'startNewColumn')) {
          pages.next();
        }
        onPageOf.set(group.name, pages.pages.length - 1);
        const own = groupBands(root, 'groupHeader', group.name);
        const room = Number(attributeOf(group.element, 'minHeightToStartNewPage')) || 0;
        own.forEach(key => {
          pages.band(key, room);
        });
        if (flag(group.element, 'isReprintHeaderOnEachPage', 'reprintHeaderOnEachPage')) {
          pages.open.push(...own);
        }
      }
    }
    details.forEach(key => {
      pages.band(key);
    });
  }
  if (rows.length) {
    closed(0);
  }
}
/** What a chart shows where it is designed, of all the rows of its data set. */
export function chartShown(report: Report, item: Item, files: Files): ChartData | undefined {
  const { root } = readXml(report.text);
  const element = root && itemsOf(root).find(one => one.key === item.key)?.element;
  if (!root || !element) {
    return undefined;
  }
  const parameters = parametersOf(root);
  const filler = new Filler(report, root, files, parameters);
  const run = new Run(root, parameters);
  run.before(filler.rowsOf(MAIN, parameters)[0]);
  return filler.charted(element, item, run.kept);
}
