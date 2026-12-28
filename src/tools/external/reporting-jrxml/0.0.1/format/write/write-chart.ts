/* Writes a chart, by what changes of it, or anew where its kind asks for another element. */
import {
  type ChartSaid,
  type Find,
  type Markup,
  attributeOf,
  childOf,
  childrenOf,
  markupOf,
  readDate,
  saidAt,
  tag,
  titled as titledName,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { readJrxml } from '../reading/read-jrxml';
import { formIn, named, open, setItem, setJava, setSlot } from './edit';
import { type Form, chartTypeOf, componentOf, numberIn, slotOf } from '../reading/dialect-items';
import { bandOf, chartPaths, dataForm } from '../reading/dialect';
import {
  chartMarkup,
  dataMarkup,
  hexOf,
  legendOf,
  plotMarkup,
  radarMarkup,
  rangesMarkup,
  seriesColours,
  seriesJava,
  seriesMarkup,
} from '../markup';
import { type XmlElement, elementsOf } from '../../../../../libraries/library-xml/0.0.1/public';
import { splitOf, written } from '../expression';
import { MAIN, heldBy } from '../reading/data';
import { byDay, typeFor } from '../charts';
import { elementNamed, textOfCell } from '../reading/read-items';
import { declared, renamed, setLook, setWords } from './write-look';
import { seriesIn } from '../reading/read';
import { COMPONENTS, java } from '../markup-items';
import { newUuid } from '../../disk/values';
import { groupsIn } from '../runs';

/* ---- charts ------------------------------------------------------------------------------------------------------------------- */

/* how fine the dates of a chart are: a time is told apart to the minute, a day to the day */
export function periodOf(text: string, chart: ChartSaid): string {
  const said = chart.series[0]?.values.x ?? '';
  const field = /^\s*\$F\{([^{}]+)\}\s*$/.exec(said)?.[1];
  const sheet = readJrxml(text).data.find(one => one.name === chart.data)?.sheet;
  const at = sheet?.fields.findIndex(one => one.name === field) ?? -1;
  const isDay = sheet?.rows.every(row => {
    const date = readDate(row[at] ?? '');
    return !date || date.getTime() % 86_400_000 === 0;
  });
  return at >= 0 && isDay === false ? 'Minute' : 'Day';
}
const LABELLED = ['pie', 'bar', 'stackedBar', 'bar3D', 'stackedBar3D', 'pie3D'];
const isDial = (type: string): boolean => type === 'meter' || type === 'thermometer';
/* what a chart says around its plot: its titles, its legend, its scale, each only where it is asked */
export function titled(report: Markup, key: string, chart: ChartSaid, has: (of: keyof ChartSaid) => boolean): void {
  const find = named(key);
  const element = report.find(find);
  const type = chartTypeOf(element);
  const paths = chartPaths(element, type);
  if (has('title')) {
    setJava(report, find, paths.title, chart.title);
  }
  if (has('subtitle')) {
    const path = element.local === 'element' ? 'subtitleExpression' : 'chart/chartSubtitle/subtitleExpression';
    setJava(report, find, path, chart.subtitle ?? '');
  }
  if (has('legend')) {
    setSlot(report, find, paths.legendShown, String(chart.legend !== 'none'));
    if (chart.legend !== 'none') {
      setSlot(report, find, paths.legendPlace, legendOf(chart));
    }
  }
  if (isDial(type)) {
    if (has('min')) {
      setJava(report, find, `${paths.plot}/dataRange/lowExpression`, chart.min || '0', true);
    }
    if (has('max')) {
      setJava(report, find, `${paths.plot}/dataRange/highExpression`, chart.max || '100', true);
    }
    if (has('format')) {
      setSlot(report, find, [`${paths.plot}/valueDisplay`, 'mask'], chart.format || '#,##0.###');
    }
    return;
  }
  if (has('labels')) {
    if (LABELLED.includes(type)) {
      setSlot(report, find, paths.labels, String(chart.labels));
    } else if (chart.labels) {
      throw new Error('JasperReports writes amounts in bars, columns and pies only.');
    }
  }
  if (type === 'pie' || type === 'pie3D') {
    return;
  }
  if (has('categoryTitle')) {
    setJava(report, find, paths.acrossTitle, chart.categoryTitle);
  }
  if (has('valueTitle')) {
    setJava(report, find, paths.upTitle, chart.valueTitle);
  }
  if (has('min')) {
    setJava(report, find, paths.min, chart.min, true);
  }
  if (has('max')) {
    setJava(report, find, paths.max, chart.max, true);
  }
  if (has('format')) {
    setSlot(report, find, paths.upFormat, chart.format || null);
  }
}
/* the children of an element with some names, taken away and written anew */
export function anew(report: Markup, parent: Find, names: readonly string[], markup: readonly string[]): void {
  const old: Find = root => {
    const found = parent(root);
    return found && elementsOf(found).find(one => names.includes(one.local));
  };
  while (old(report.root)) {
    report.remove(old);
  }
  for (const one of markup) {
    report.insert(parent, one);
  }
}
/* a chart whose category is a field of dates, with the day of it as its category */
export function dayed(text: string, chart: ChartSaid): ChartSaid {
  const split = splitOf(chart.category);
  const data = readJrxml(text).data.find(one => one.name === (chart.data || MAIN));
  return split && !split.measure && data?.fields.find(one => one.name === split.field)?.type === 'date'
    ? { ...chart, category: byDay(chart.kind, chart.category) }
    : chart;
}
/* Writes what changes of a chart. */
export function chart(text: string, key: string, change: Partial<ChartSaid>): string {
  const report = open(text);
  const now = readJrxml(text).items.get(key)?.chart;
  if (!now) {
    throw new Error(`"${key}" is no chart of the report.`);
  }
  let next: ChartSaid = { ...now, ...change };
  if (now.group && change.group === '' && !change.series) {
    /* what the group split is one series again, by the name of what it shows */
    next = {
      ...next,
      series: next.series.map(one => {
        const field = splitOf(one.values.value ?? '')?.field;
        return field ? { ...one, name: titledName(field) } : one;
      }),
    };
  }
  next = dayed(text, next);
  const find = named(key);
  const element = report.find(find);
  const type = chartTypeOf(element);
  const form = formIn(report);
  const has = (of: keyof ChartSaid): boolean => change[of] !== undefined;
  const isRadar = now.kind === 'radar';
  const [own] = typeFor(next.kind);
  const all = (): boolean => true;
  if (own === 'gantt' && [change.min, change.max].some(one => one && !Number.isNaN(Number(one)))) {
    throw new Error('The scale of a plan is one of dates: a number is no end of it.');
  }
  if (isRadar && own === 'radar' && (change.palette?.length || change.series?.some(one => one.colour))) {
    throw new Error('JasperReports gives a radar colours of its own.');
  }
  if (isRadar && own === 'radar') {
    report.replace(root => componentOf(elementNamed(root, key) ?? root), radarMarkup(form, next));
    return declared(report);
  }
  if (isRadar || own === 'radar') {
    /* a radar is another element than a chart: it stands where the chart stood, with the same id */
    const [path] = slotOf(element, 'x');
    const from = path ? under(element, path) : element;
    const place = Object.fromEntries(
      (from?.attributes ?? [])
        .filter(one => !['kind', 'chartType'].includes(one.name))
        .map(one => [one.name, one.value]),
    );
    const said = [
      'x',
      'y',
      'width',
      'height',
      'uuid',
      'key',
      'positionType',
      'style',
      'mode',
      'backcolor',
      'forecolor',
    ];
    report.replace(
      find,
      chartMarkup(
        form,
        next,
        Object.fromEntries(Object.entries(place).filter(([name]) => said.includes(name))),
        periodOf(text, next),
      ),
    );
    if (own !== 'radar') {
      titled(report, key, next, all);
    }
    return declared(report);
  }
  const is3D = `${own}3D` === type;
  if (now.kind !== next.kind && own !== type && !is3D) {
    /* another type: its titles and what is around it stay, its data and its plot are those of the new one */
    const paths = chartPaths(element, type);
    report.remove(root => under(elementNamed(root, key), paths.plot));
    const kept = dataForm(own) === dataForm(type) && !has('series') && !has('group') && !has('category');
    const data: Find = root => under(elementNamed(root, key), paths.data);
    if (!kept) {
      report.replace(data, dataMarkup(form, own, next, periodOf(text, next)));
    }
    if (form === 7) {
      report.setAttribute(find, 'chartType', own);
    } else {
      renamed(report, find, `${own}Chart`);
    }
    report.insert(find, plotMarkup(form, own, next));
    titled(report, key, next, of =>
      of === 'labels'
        ? (next.labels || own === 'pie') && LABELLED.includes(own)
        : has(of) || !['title', 'subtitle', 'legend'].includes(of),
    );
  } else {
    const paths = chartPaths(element, type);
    const data: Find = root => under(elementNamed(root, key), paths.data);
    if (has('kind')) {
      const [, orientation] = typeFor(next.kind);
      setSlot(report, find, [paths.colours, 'orientation'], orientation ?? null);
    }
    if (has('series') || has('group') || has('category')) {
      const dataIs = dataForm(type, form);
      const count = Math.max(1, next.series.length);
      const before = seriesIn(element).length;
      for (let at = 0; at < Math.min(count, before); at++) {
        for (const [name, said] of seriesJava(dataIs, next, at)) {
          const series: Find = root => seriesIn(elementNamed(root, key) ?? root)[at];
          if (saidAt(series(report.root), name) !== said) {
            report.setText(series, name, said, true);
          }
        }
      }
      for (let at = count; at < before && dataIs.series; at++) {
        report.remove(root => seriesIn(elementNamed(root, key) ?? root)[count]);
      }
      for (let at = before; at < count && dataIs.series; at++) {
        report.insert(data, seriesMarkup(form, dataIs, next, at));
      }
      if (dataIs.seven === 'timeSeries' && has('series')) {
        report.setAttribute(data, 'timePeriod', periodOf(text, next));
      }
    }
    if (!isDial(type) && (has('palette') || next.series.some((one, at) => one.colour !== now.series[at]?.colour))) {
      anew(report, report.reach(find, paths.colours), ['seriesColor'], seriesColours(form, next));
    } else if (isDial(type) && has('ranges')) {
      anew(
        report,
        root => under(elementNamed(root, key), paths.plot),
        ['meterInterval', 'interval', 'lowRange', 'mediumRange', 'highRange'],
        rangesMarkup(form, next),
      );
    }
    if (type === 'thermometer' && next.series[0]?.colour) {
      setSlot(report, find, [paths.plot, 'mercuryColor'], hexOf(next.series[0].colour));
    }
    titled(report, key, next, has);
  }
  if (has('data')) {
    const paths = chartPaths(report.find(find));
    const isMain = !next.data || next.data === MAIN;
    if (isMain) {
      report.remove(root =>
        under(elementNamed(root, key), form === 7 ? paths.run : paths.run.replace(/\/datasetRun$/, '')),
      );
    } else {
      const holder = report.reach(find, paths.run.replace(/\/datasetRun$/, ''));
      if (!childOf(holder(report.root), 'datasetRun')) {
        report.insert(holder, tag('datasetRun', { subDataset: next.data }), root => {
          const first = holder(root);
          return form === 7 && first ? elementsOf(first)[0] : undefined;
        });
      }
      report.setAttribute(root => childOf(holder(root), 'datasetRun'), 'subDataset', next.data);
    }
    setItem(report, key, 'evaluationTime', isMain ? 'Report' : null);
  }
  return declared(report);
}

/* ---- tables ------------------------------------------------------------------------------------------------------------------- */

/* a cell as it is written, with other words, another format, another side or another width, and else as it is */
export function redone(
  form: Form,
  markup: string,
  change: { text?: string; format?: string | null; align?: string | null; width?: number; anew?: boolean },
): string {
  /* what the file says of its prefixes stands around the cell, not on it */
  const said = markup.split('<').map(one => /^[\w.-]+(?=:)/.exec(one)?.[0]);
  const prefixes = [...new Set(said)]
    .filter(Boolean)
    .map(prefix => ` xmlns:${prefix}="${COMPONENTS}"`)
    .join('');
  const start =
    form === 7
      ? `<jasperReport${prefixes}><title height="1">`
      : `<jasperReport xmlns="jasperreports"${prefixes}><title><band height="1">`;
  const end = form === 7 ? '</title></jasperReport>' : '</band></title></jasperReport>';
  /* its items are found in a frame that stands for the cell */
  const cell = open(`${start}${markup}${end}`);
  const inside = (root: XmlElement): XmlElement | undefined => elementsOf(bandOf(root, 'title') ?? root)[0];
  const item: Find = root => textOfCell(inside(root));
  if (!item(cell.root)) {
    return markup;
  }
  const uuid = newUuid();
  setSlot(cell, item, slotOf(cell.find(item), 'uuid'), uuid);
  /* the steps of an item work by its key: the cell's own stands in the band by itself while they do */
  const lone = open(`${start}${markupOf(cell.text, cell.find(item))}${end}`);
  if (change.text !== undefined) {
    setWords(lone, uuid, change.text);
  }
  if (change.format !== undefined) {
    setLook(lone, uuid, 'format', change.format);
  }
  if (change.align !== undefined) {
    setLook(lone, uuid, 'align', change.align);
  }
  if (change.width !== undefined) {
    const own = lone.find(named(uuid));
    const [x, wide] = [numberIn(own, 'x'), numberIn(own, 'width')];
    const room = Math.max(1, change.width - 2 * x);
    setItem(lone, uuid, 'width', String(Math.round(wide === room ? wide : Math.max(1, room))));
  }
  setItem(lone, uuid, 'evaluationTime', null);
  cell.replace(item, markupOf(lone.text, lone.find(named(uuid))));
  return cell.text.slice(start.length, -end.length);
}
const NEW_GROUP = 'By';
/* the group of a data set that gathers by an expression, made where it has none, with its rows in that order */
export function groupFor(report: Markup, data: string, by: string): string {
  const held: Find = root => heldBy(root, data);
  const said = written(by);
  const all = groupsIn(report.find(held));
  const same = all.find(one => one.by === said);
  if (same) {
    return same.name;
  }
  let name = NEW_GROUP;
  for (let at = 2; all.some(one => one.name === name); at++) {
    name = `${NEW_GROUP}${at}`;
  }
  report.insert(held, tag('group', { name }, java(formIn(report) === 7 ? 'expression' : 'groupExpression', said)));
  const field = /^\$F\{([^{}]+)\}$/.exec(said)?.[1];
  if (field && !childrenOf(held(report.root), 'sortField').some(one => attributeOf(one, 'name') === field)) {
    report.insert(held, tag('sortField', { name: field }), root => childrenOf(held(root), 'sortField')[0]);
  }
  return name;
}
