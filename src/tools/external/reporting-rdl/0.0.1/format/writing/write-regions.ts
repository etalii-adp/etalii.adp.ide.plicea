/* Writes the words of a text, and what changes of a chart or a table. */
import { type XmlElement, elementsOf } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type ChartSaid,
  type Find,
  type Markup,
  type TableSaid,
  attributeOf,
  childOf,
  childrenOf,
  markupOf,
  saidAt,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { PLACE, named, open, partsOfText, penOf, setLook } from '../edit';
import { isExpression } from '../expression';
import { categories, categoryOf, chartData, legends, palette, paragraphs, seriesMembers, titles } from './markup';
import { elementNamed, readRdl } from '../reading/read-rdl';
import { type ColumnCells, cellsFor, chartMarkup, label, ranges, tableParts } from './markup-regions';
import { gaugeIn, gridOf, partsIn } from '../reading/read';
import { textIn } from '../reading/read-items';
import { pointsOf } from '../units';

/* the markup of a style without the element around it */
const styleOf = (text: string, element: XmlElement | undefined): string => {
  const style = childOf(element, 'Style');
  return elementsOf(style ?? { ...NO_ELEMENT })
    .map(one => markupOf(text, one))
    .join('\n');
};
const NO_ELEMENT: XmlElement = {
  kind: 'element',
  name: '',
  local: '',
  attributes: [],
  children: [],
  span: { start: 0, end: 0 },
  tag: { start: 0, end: 0 },
  line: 0,
  column: 0,
};
/* Sets the words of a text box, by its runs. */
export function setWords(report: Markup, key: string, words: string): void {
  const element = report.find(named(key));
  if (element.local !== 'Textbox') {
    return;
  }
  if (childOf(element, 'Value')) {
    report.setText(named(key), 'Value', words);
    return;
  }
  const runs = partsOfText(report, key, 'run');
  const [only] = runs;
  if (only && runs.length === 1 && (isExpression(words) || !words.includes('\n'))) {
    report.setText(only, 'Value', words);
    return;
  }
  const [paragraph] = childrenOf(childOf(element, 'Paragraphs'), 'Paragraph');
  const [run] = childrenOf(childOf(paragraph, 'TextRuns'), 'TextRun');
  const made = paragraphs(words, styleOf(report.text, run), styleOf(report.text, paragraph));
  if (childOf(element, 'Paragraphs')) {
    report.replace(root => under(elementNamed(root, key), 'Paragraphs'), made);
  } else {
    report.insert(named(key), made);
  }
}

/* puts markup in the place of a child of an item, or adds it, or takes it away where there is none any more */
function put(report: Markup, key: string, path: string, markup: string | null): void {
  const at: Find = root => under(elementNamed(root, key), path);
  if (markup === null) {
    report.remove(at);
  } else if (at(report.root)) {
    report.replace(at, markup);
  } else {
    const names = path.split('/');
    report.insert(report.reach(named(key), names.slice(0, -1).join('/')), markup);
  }
}
const isDial = (chart: ChartSaid): boolean => chart.kind === 'gauge' || chart.kind === 'thermometer';
/* Writes what changes of a chart. */
export function chart(text: string, key: string, change: Partial<ChartSaid>): string {
  const report = open(text);
  const item = readRdl(text).items.get(key);
  const now = item?.chart;
  if (!item || !now) {
    throw new Error(`"${key}" is no chart of the report.`);
  }
  const next: ChartSaid = { ...now, ...change };
  const has = (...of: ReadonlyArray<keyof ChartSaid>): boolean => of.some(one => change[one] !== undefined);
  const pen = penOf(text);
  if (now.kind !== next.kind && (isDial(now) || isDial(next))) {
    /* a gauge is another element than a chart: it stands where the chart stood, under the same name */
    const element = report.find(named(key));
    const place = PLACE.flatMap(one => {
      const found = childOf(element, one);
      return found ? [markupOf(text, found)] : [];
    });
    report.replace(named(key), chartMarkup(pen, attributeOf(element, 'Name') ?? key, next, ...place));
    return report.text;
  }
  if (isDial(next)) {
    const scale = `${gaugeIn(report.find(named(key)))?.radial === false ? 'LinearGauges/LinearGauge/GaugeScales/LinearScale' : 'RadialGauges/RadialGauge/GaugeScales/RadialScale'}`;
    const pointer: Find = root => {
      const found = gaugeIn(elementNamed(root, key) ?? NO_ELEMENT);
      return elementsOf(childOf(found?.scale, 'GaugePointers') ?? NO_ELEMENT)[0];
    };
    if (has('series')) {
      report.setText(pointer, 'GaugeInputValue/Value', next.series[0]?.values.value ?? '');
      report.setText(pointer, 'Style/BackgroundColor', next.series[0]?.colour ?? null);
    }
    if (has('min')) {
      report.setText(named(key), `${scale}/MinimumValue/Value`, next.min || '0');
    }
    if (has('max')) {
      report.setText(named(key), `${scale}/MaximumValue/Value`, next.max || '100');
    }
    if (has('format')) {
      report.setText(named(key), `${scale}/ScaleLabels/Style/Format`, next.format || null);
    }
    if (has('ranges')) {
      put(report, key, `${scale}/ScaleRanges`, next.ranges.length ? ranges(next) : null);
    }
    if (has('title')) {
      const at = 'GaugeLabels/GaugeLabel/Text';
      if (next.title && under(report.find(named(key)), at)) {
        report.setText(named(key), at, next.title);
      } else {
        put(report, key, 'GaugeLabels', next.title ? label(next.title) : null);
      }
    }
  } else {
    const kinds = has('kind', 'series', 'labels', 'group');
    const name = attributeOf(report.find(named(key)), 'Name') ?? 'Chart';
    if (has('category') || (has('kind', 'series') && categoryOf(next) !== categoryOf(now))) {
      put(report, key, 'ChartCategoryHierarchy', categories(pen, name, next));
    }
    if (kinds) {
      /* the kinds of a chart are those of its series: one of its own stays only where it is not the whole that changes */
      const own = has('kind') ? { ...next, series: next.series.map(({ kind: _, ...one }) => one) } : next;
      put(report, key, 'ChartSeriesHierarchy', seriesMembers(pen, name, own));
      put(report, key, 'ChartData', chartData(own));
    }
    if (has('kind') && (next.kind === 'time') !== (now.kind === 'time')) {
      report.setText(named(key), `${CATEGORY}/Scalar`, next.kind === 'time' ? 'true' : null);
    }
    if (has('title')) {
      const at = 'ChartTitles/ChartTitle/Caption';
      if (next.title && under(report.find(named(key)), at)) {
        report.setText(named(key), at, next.title);
      } else {
        put(report, key, 'ChartTitles', next.title ? titles(next.title) : null);
      }
    }
    if (has('legend')) {
      put(report, key, 'ChartLegends', legends(next.legend));
    }
    if (has('categoryTitle')) {
      report.setText(named(key), `${CATEGORY}/ChartAxisTitle/Caption`, next.categoryTitle);
    }
    if (has('valueTitle')) {
      report.setText(named(key), `${VALUE}/ChartAxisTitle/Caption`, next.valueTitle);
    }
    if (has('min')) {
      report.setText(named(key), `${VALUE}/Minimum`, next.min || null);
    }
    if (has('max')) {
      report.setText(named(key), `${VALUE}/Maximum`, next.max || null);
    }
    if (has('format')) {
      report.setText(named(key), `${VALUE}/Style/Format`, next.format || null);
    }
    if (has('palette')) {
      report.setText(named(key), 'Palette', next.palette.length ? 'Custom' : null);
      put(report, key, 'ChartCustomPaletteColors', next.palette.length ? palette(next.palette) : null);
    }
  }
  if (has('data')) {
    report.setText(named(key), 'DataSetName', next.data || null);
  }
  return report.text;
}
const CATEGORY = 'ChartAreas/ChartArea/ChartCategoryAxes/ChartAxis';
const VALUE = 'ChartAreas/ChartArea/ChartValueAxes/ChartAxis';

/* ---- tables ----------------------------------------------------------------------------------------------------------- */

/* the markup of a cell with other words, another format or another side, and else as it is */
function redone(
  markup: string,
  change: { text?: string; format?: string | null; align?: string | null; name?: string },
): string {
  const cell = open(`<Report>${markup}</Report>`);
  const key = attributeOf(elementsOf(cell.root)[0] ?? cell.root, 'Name') ?? '';
  if (change.text !== undefined) {
    setWords(cell, key, change.text);
  }
  if (change.format !== undefined) {
    setLook(cell, key, 'format', change.format);
  }
  if (change.align !== undefined) {
    setLook(cell, key, 'align', change.align);
  }
  if (change.name) {
    cell.setAttribute(named(key), 'Name', change.name);
  }
  return cell.text.slice('<Report>'.length, -'</Report>'.length);
}
/* Writes what changes of a table. */
export function table(text: string, key: string, change: Partial<TableSaid>): string {
  const report = open(text);
  const now = readRdl(text).items.get(key)?.table;
  const element = report.find(named(key));
  if (!now) {
    throw new Error(`"${key}" is no table of columns: change it in the text of the report.`);
  }
  const next: TableSaid = { ...now, ...change };
  if (change.data !== undefined) {
    report.setText(named(key), 'DataSetName', next.data || null);
  }
  if (!change.columns && change.group === undefined && change.summary === undefined) {
    return report.text;
  }
  if (!next.columns.length) {
    throw new Error('A table has at least one column.');
  }
  const grid = gridOf(element);
  const parts = partsIn(grid) ?? { by: '' };
  const pen = penOf(text);
  const markupAt = (row: number | undefined, column: number): string | undefined => {
    const item = row === undefined ? undefined : grid.cells[row]?.[column]?.item;
    return item && markupOf(text, item);
  };
  const main = parts.detail ?? parts.groupRow;
  /* the column each was before: the same one, one of the same value, or the one in its place */
  const free = new Set(now.columns.keys());
  const claim = (at: number | undefined): number | undefined => {
    if (at !== undefined && free.has(at)) {
      free.delete(at);
      return at;
    }
    return undefined;
  };
  const find = (test: (one: TableSaid['columns'][number]) => boolean): number | undefined =>
    [...free].find(at => now.columns[at] && test(now.columns[at]));
  const from = next.columns.map(one => claim(find(old => old.value === one.value && old.header === one.header)));
  next.columns.forEach((one, at) => {
    from[at] ??= claim(find(old => old.value === one.value) ?? find(old => !!old.header && old.header === one.header));
  });
  if (next.columns.length === now.columns.length) {
    next.columns.forEach((_, at) => {
      from[at] ??= claim(at);
    });
  }
  const totals = next.columns.some(one => one.total);
  const columns = next.columns.map((one, at): ColumnCells => {
    const old = from[at];
    /* a new column looks as the last one does */
    const like = old ?? now.columns.length - 1;
    const before = now.columns[like];
    const fresh = cellsFor(pen, one, at ? undefined : next.group);
    const cell = (row: number | undefined, words: string, made: string, formats: boolean): string => {
      const markup = markupAt(row, like);
      const box = row === undefined ? undefined : grid.cells[row]?.[like]?.item;
      if (!markup || box?.local !== 'Textbox') {
        return made;
      }
      return redone(markup, {
        ...(textIn(box) === words ? {} : { text: words }),
        ...(formats && before?.format !== one.format ? { format: one.format ?? null } : {}),
        ...(before?.align === one.align ? {} : { align: one.align ?? null }),
        ...(old === undefined ? { name: pen.name(attributeOf(box, 'Name') ?? 'Cell') } : {}),
      });
    };
    const group = at
      ? undefined
      : parts.groupRow !== undefined && parts.detail !== undefined
        ? markupAt(parts.groupRow, 0)
        : undefined;
    return {
      header: cell(parts.header, one.header, fresh.header, false),
      group: group && next.group === now.group ? group : group ? redone(group, { text: next.group }) : fresh.group,
      detail: cell(main, one.value, fresh.detail, true),
      total: cell(parts.total, one.total ?? '', fresh.total, true),
      width: one.width,
    };
  });
  const high = (row: number | undefined, or: number): number => (row === undefined ? or : (grid.heights[row] ?? or));
  const made = tableParts(pen, key, columns, {
    header: parts.header !== undefined || next.columns.some(one => one.header),
    groupRow: !!next.group && (parts.groupRow !== undefined || !now.group || now.summary),
    detail: !next.summary || !next.group,
    total: totals || (parts.total !== undefined && !change.columns),
    by: next.group,
    heights: {
      header: high(parts.header, 18),
      group: high(parts.groupRow, 18),
      detail: high(main, 18),
      total: high(parts.total, 18),
    },
  });
  ['TablixBody', 'TablixColumnHierarchy', 'TablixRowHierarchy'].forEach((name, at) => {
    /* the hierarchies are written anew only where the rows or the columns are others */
    put(report, key, name, made[at] ?? null);
  });
  const wide = next.columns.reduce((sum, one) => sum + one.width, 0);
  report.setText(named(key), 'Width', pen.length(wide));
  const heights = childrenOf(under(elementNamed(report.root, key), 'TablixBody/TablixRows'), 'TablixRow').reduce(
    (sum, one) => sum + (pointsOf(saidAt(one, 'Height')) ?? 0),
    0,
  );
  report.setText(named(key), 'Height', pen.length(heights));
  return report.text;
}
