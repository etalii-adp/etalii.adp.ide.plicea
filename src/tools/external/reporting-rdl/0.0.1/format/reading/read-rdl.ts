/* Reads a whole RDL file as a report, and finds what is wrong in it. */
import { type XmlElement, elementsOf, readXml } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type Box,
  CHARTS,
  type ColumnSaid,
  type Finding,
  type Item,
  type Parameter,
  type Report,
  type Section,
  type TableSaid,
  allOf,
  attributeOf,
  childOf,
  childrenOf,
  partsOf,
  saidAt,
} from '../../../../../libraries/library-report/0.0.1/public';
import { NOTHING, chartIn, dialIn, gridOf, headerSizes, partsIn } from './read';
import {
  BODY,
  FOOTER,
  HEADER,
  KINDS,
  dataSetOf,
  lookOf,
  pageOf,
  partOf,
  saysOf,
  sectionIn,
  textIn,
} from './read-items';
import { perhaps } from '../../../../../../core/platform/present';
import { pointsOf } from '../units';
import { isExpression, readExpression } from '../expression';
import type { Member } from '../members';

const ALIGNS = { left: 'left', center: 'center', right: 'right' } as const;
function tableIn(table: XmlElement): TableSaid | undefined {
  const grid = gridOf(table);
  const parts = partsIn(grid);
  if (!parts) {
    return undefined;
  }
  const main = parts.detail ?? parts.groupRow ?? 0;
  const box = (row: number | undefined, at: number): XmlElement | undefined =>
    row === undefined ? undefined : grid.cells[row]?.[at]?.item;
  if (grid.widths.some((_, at) => box(main, at)?.local !== 'Textbox' || (grid.cells[main]?.[at]?.over ?? 1) > 1)) {
    return undefined;
  }
  return {
    data: saidAt(table, 'DataSetName') ?? '',
    columns: grid.widths.map((width, at): ColumnSaid => {
      const cell = box(main, at) ?? NOTHING;
      const [head, foot] = [box(parts.header, at), box(parts.total, at)];
      const look = lookOf(cell);
      const align = perhaps(ALIGNS[(look.align ?? '').toLowerCase() as keyof typeof ALIGNS]);
      const total = foot?.local === 'Textbox' ? textIn(foot) : '';
      return {
        header: head?.local === 'Textbox' ? textIn(head) : '',
        value: textIn(cell),
        width,
        ...(align ? { align } : {}),
        ...(look.format ? { format: look.format } : {}),
        ...(total ? { total } : {}),
      };
    }),
    group: parts.by,
    summary: parts.detail === undefined,
  };
}

/* ---- the whole of it --------------------------------------------------------------------------------------------------------- */

/** The items in an element, from back to front: by their ZIndex, and else as they are written. */
export const stackedIn = (element: XmlElement | undefined): XmlElement[] =>
  elementsOf(childOf(element, 'ReportItems') ?? NOTHING)
    .filter(one => KINDS[one.local])
    .map(one => ({ one, z: Number(saidAt(one, 'ZIndex')) || 0 }))
    .sort((a, b) => a.z - b.z)
    .map(entry => entry.one);

const COUNTED = /^[A-Za-z_]\w*$/;
/** A report as the designer shows it, from the text of its file. */
export function readRdl(text: string): Report {
  const document = readXml(text);
  const { root } = document;
  const faultOf = (message: string, line = 1, column = 1): Report => ({
    text,
    title: '',
    about: '',
    page: { width: 612, height: 792, left: 72, right: 72, top: 72, bottom: 72 },
    sections: [],
    items: new Map(),
    data: [],
    parameters: [],
    findings: [],
    fault: { severity: 'error', message, line, column },
  });
  if (document.fault) {
    return faultOf(document.fault.message, document.fault.line, document.fault.column);
  }
  if (root?.local !== 'Report') {
    return faultOf(`The file is no report definition: it starts with <${root?.name ?? ''}> rather than <Report>.`);
  }
  const part = partOf(root);
  if (!childOf(part, 'Body')) {
    return faultOf('The report has no Body, which holds what it shows.');
  }
  const findings: Finding[] = [];
  const says = (severity: Finding['severity'], message: string, at: XmlElement, item?: string): void => {
    findings.push({ severity, message, line: at.line, column: at.column, ...(item === undefined ? {} : { item }) });
  };
  const data = childrenOf(childOf(root, 'DataSets'), 'DataSet').map(one => dataSetOf(root, one));
  const page = pageOf(root);
  const length = (name: string, or: number): number => pointsOf(saidAt(page, name)) ?? or;
  const items = new Map<string, Item>();
  const keyOf = (element: XmlElement): string => {
    const name = attributeOf(element, 'Name') ?? '';
    if (!name) {
      says(
        'error',
        `A ${KINDS[element.local]?.[1].toLowerCase() ?? 'part'} has no Name, which every item of a report has.`,
        element,
      );
      return `@${element.line}.${element.column}`;
    }
    if (items.has(name)) {
      says('error', `Two items are called "${name}": each has a name of its own.`, element, name);
      return `${name}@${element.line}`;
    }
    if (!COUNTED.test(name)) {
      says(
        'error',
        `"${name}" is no name of an item: it is made of letters, digits and _, and starts with a letter.`,
        element,
        name,
      );
    }
    return name;
  };
  const read = (
    element: XmlElement,
    section: string,
    from: { x: number; y: number },
    within?: string,
    fixed?: Box,
  ): void => {
    const [kind, what] = KINDS[element.local] ?? ['other', element.local];
    const key = keyOf(element);
    const at = (name: string): number => pointsOf(saidAt(element, name)) ?? 0;
    const [w, h] = [at('Width'), at('Height')];
    const box: Box = fixed ?? {
      x: from.x + at('Left') + Math.min(0, w),
      y: from.y + at('Top') + Math.min(0, h),
      width: Math.abs(w),
      height: Math.abs(h),
    };
    const chart =
      element.local === 'Chart' ? chartIn(element) : element.local === 'GaugePanel' ? dialIn(element) : undefined;
    const said = kind === 'text' ? textIn(element) : undefined;
    const table = element.local === 'Tablix' ? tableIn(element) : undefined;
    const unshown =
      kind === 'other'
        ? `${what} is kept in the file and not shown here.`
        : saidAt(element, 'Visibility/Hidden')?.toLowerCase() === 'true'
          ? 'It is hidden on the report.'
          : undefined;
    if (kind === 'other') {
      says('warning', `${what} "${key}" is kept in the file, but Plicea does not show it.`, element, key);
    }
    items.set(key, {
      key,
      kind,
      name: attributeOf(element, 'Name') ?? what,
      what: chart
        ? `${CHARTS[chart.kind].label}${chart.kind === 'gauge' || chart.kind === 'thermometer' ? '' : ' chart'}`
        : what,
      section,
      ...(within === undefined ? {} : { within }),
      box,
      ...(said === undefined ? {} : { text: said, says: saysOf(said) }),
      look: lookOf(element),
      ...(chart ? { chart } : {}),
      ...(table ? { table } : {}),
      ...(kind === 'image' ? { source: saidAt(element, 'Value') ?? '' } : {}),
      ...(fixed ? { fixed: true } : {}),
      ...(unshown ? { unshown } : {}),
      line: element.line,
    });
    if (chart?.data && !data.some(one => one.name === chart.data)) {
      says('error', `"${key}" shows the data set "${chart.data}", which the report does not have.`, element, key);
    }
    for (const child of stackedIn(element)) {
      read(child, section, box, key);
    }
    if (element.local === 'Tablix') {
      const set = saidAt(element, 'DataSetName');
      if (set && !data.some(one => one.name === set)) {
        says('error', `"${key}" shows the data set "${set}", which the report does not have.`, element, key);
      }
      cellsOf(element, box).forEach(({ item, box: cell }) => {
        read(item, section, box, key, cell);
      });
    }
  };
  const sections: Section[] = [];
  for (const [key, label] of [
    [HEADER, 'Page header'],
    [BODY, 'Body'],
    [FOOTER, 'Page footer'],
  ] as const) {
    const element = sectionIn(root, key);
    sections.push({
      key,
      label,
      height: element ? (pointsOf(saidAt(element, 'Height')) ?? 0) : 36,
      ...(element ? {} : { offered: true }),
    });
    for (const child of stackedIn(element)) {
      read(child, key, { x: 0, y: 0 });
    }
  }
  if (childrenOf(childOf(root, 'ReportSections'), 'ReportSection').length > 1) {
    says('warning', 'The report has several sections, of which Plicea shows the first.', root);
  }
  for (const set of data) {
    if (set.kept === 'query' && !set.sheet) {
      findings.push({
        severity: 'warning',
        message: `The rows of "${set.name}" are asked of ${set.query?.language === 'SQL' ? 'SQL Server' : `"${set.query?.language ?? ''}"`} by a report server. Give it sample rows in the view Table to see the report here.`,
        line: set.line,
        column: 1,
      });
    }
  }
  const fieldNames = new Set(data.flatMap(one => one.fields.map(field => field.name)));
  const parameters = childrenOf(childOf(root, 'ReportParameters'), 'ReportParameter').map((one): Parameter => ({
    name: attributeOf(one, 'Name') ?? '',
    type:
      ({ string: 'text', datetime: 'date', boolean: 'boolean' } as const)[
        (saidAt(one, 'DataType') ?? 'String').toLowerCase()
      ] ?? 'number',
    prompt: saidAt(one, 'Prompt') ?? '',
    value: saidAt(one, 'DefaultValue/Values/Value') ?? '',
  }));
  /* every expression is read once here, so that a mistake is said where it is written, shown or not */
  const owners = [...items.values()];
  for (const element of allOf(root)) {
    const [only] = element.children;
    const said = element.children.length === 1 && only?.kind === 'text' ? only.text : '';
    if (!isExpression(said) || element.local === 'CommandText' || element.local === 'Code' || said.trim() === '=') {
      continue;
    }
    const owner = owners.filter(one => one.line <= element.line).at(-1);
    try {
      for (const one of partsOf(readExpression(said))) {
        if (one.is === 'ref' && one.of === 'field' && !fieldNames.has(one.name)) {
          says(
            'error',
            `No data set of the report has a field "${one.name}", which ${said.trim().slice(0, 80)} asks for.`,
            element,
            owner?.key,
          );
        } else if (one.is === 'ref' && one.of === 'parameter' && !parameters.some(known => known.name === one.name)) {
          says(
            'error',
            `The report has no parameter "${one.name}", which ${said.trim().slice(0, 80)} asks for.`,
            element,
            owner?.key,
          );
        }
      }
    } catch (error) {
      says(
        'warning',
        `${said.trim().slice(0, 80)} is not understood here: ${(error as Error).message}`,
        element,
        owner?.key,
      );
    }
  }
  const margin = { left: length('LeftMargin', 0), right: length('RightMargin', 0) };
  return {
    text,
    title: attributeOf(root, 'Name') ?? '',
    about: saidAt(root, 'Description') ?? '',
    page: {
      width: length('PageWidth', 612),
      height: length('PageHeight', 792),
      ...margin,
      top: length('TopMargin', 0),
      bottom: length('BottomMargin', 0),
    },
    sections,
    items,
    data,
    parameters,
    findings,
  };
}

/** The items in the cells of a table as it is designed, each with where its cell is from the corner of the section. */
export function cellsOf(table: XmlElement, box: Box): Array<{ item: XmlElement; box: Box }> {
  const grid = gridOf(table);
  const [across, down] = [headerSizes(grid.rows), headerSizes(grid.columns)];
  const sum = (sizes: readonly number[]): number => sizes.reduce((all, one) => all + one, 0);
  const found: Array<{ item: XmlElement; box: Box }> = [];
  const put = (item: XmlElement | undefined, x: number, y: number, width: number, height: number): void => {
    if (item) {
      found.push({ item, box: { x: box.x + x, y: box.y + y, width, height } });
    }
  };
  grid.corner.forEach((row, r) => {
    row.forEach((cell, c) => {
      put(
        cell.item,
        sum(across.slice(0, c)),
        sum(down.slice(0, r)),
        sum(across.slice(c, c + cell.over)),
        sum(down.slice(r, r + cell.down)),
      );
    });
  });
  /* the headers of the groups: each as long as what is under it */
  const headers = (members: readonly Member[], sizes: readonly number[], upright: boolean): void => {
    let leaf = 0;
    const walk = (among: readonly Member[], before: number): void => {
      for (const one of among) {
        const from = leaf;
        const next = before + (one.header?.size ?? 0);
        if (one.members.length) {
          walk(one.members, next);
        } else {
          leaf++;
        }
        const [start, long] = [sum(sizes.slice(0, from)), sum(sizes.slice(from, leaf))];
        if (one.header) {
          if (upright) {
            put(one.header.item, before, sum(down) + start, one.header.size, long);
          } else {
            put(one.header.item, sum(across) + start, before, long, one.header.size);
          }
        }
      }
    };
    walk(members, 0);
  };
  headers(grid.columns, grid.widths, false);
  headers(grid.rows, grid.heights, true);
  grid.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      put(
        cell.item,
        sum(across) + sum(grid.widths.slice(0, c)),
        sum(down) + sum(grid.heights.slice(0, r)),
        sum(grid.widths.slice(c, c + cell.over)),
        grid.heights[r] ?? 18,
      );
    });
  });
  return found;
}
/** The element an item of the report is written as, by its key. */
export function elementNamed(root: XmlElement, key: string): XmlElement | undefined {
  return allOf(root).find(
    one => KINDS[one.local] && (attributeOf(one, 'Name') === key || `@${one.line}.${one.column}` === key),
  );
}
