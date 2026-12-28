/* A report laid out on its pages, with its data in it, the way JasperReports fills one: a title, then the header of a
   page and of its columns, a band for every row with those of the groups around it, and the footers and the summary; a
   band that does not fit goes to the next column or the next page. What is worked out at the end of the page, the group
   or the report is filled in there. What cannot be worked out shows as #Error and is said. */
import { type Later, MOST_PAGES, type Put, type Strip, put, settled } from './strips';
import { Run, parametersOf } from './runs';
import { Filler } from './filler';
import { type XmlElement, readXml } from '../../../../libraries/library-xml/0.0.1/public';
import {
  type ChartData,
  type Files,
  type Item,
  type Laid,
  type Report,
  type Row,
  attributeOf,
  childOf,
  childrenOf,
  isTrue,
  saidAt,
} from '../../../../libraries/library-report/0.0.1/public';
import { bandOf } from './reading/dialect';
import { comesTo } from './evaluate';
import { itemsIn } from './reading/dialect-items';
import { MAIN } from './reading/data';
import { itemsOf } from './reading/read-items';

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
  readonly filler: Filler;
  readonly root: XmlElement;
  readonly report: Report;

  constructor(filler: Filler, root: XmlElement, report: Report, run: Run) {
    this.filler = filler;
    this.root = root;
    this.report = report;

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
