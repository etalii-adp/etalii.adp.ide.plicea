/* A report definition laid out on its pages, with its data in it: the items of the body from the top down, each moved
   on by what grew above it, a table as many rows long as its groups and its rows make it, and every page with the
   header and the footer. What cannot be worked out shows as #Error, as a report server shows it, and is said. */
import {
  colourOf,
  placedText,
  PLAIN,
  saidAt,
  shifted,
  textOfValue,
  under,
  type Box,
  type Dressed,
  type Files,
  type Item,
  type Laid,
  type PageLaid,
  type Placed,
  type Report,
  type Row,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import { attributeOf, childOf, childrenOf } from '../../../../libraries/library-report/0.0.1/public';
import { elementsOf, readXml, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { comesTo, type Known, type Where } from './evaluate';
import type { Member } from './members';
import { plotted } from './plot';
import { BODY, FOOTER, gridOf, HEADER, headerSizes, KINDS, runsOf, sectionIn, textIn } from './read';
import { everywhere, filtered, gathered, isHidden, knownOf, shownAs, sorted } from './rows';
import { sortsIn } from './members';
import { pointsOf } from './units';

const MOST_PAGES = 200;
const MOST_ROWS = 5000;

/* what stays together on a page: where it is from the top of the body, and what it places from there */
interface Strip {
  readonly y: number;
  readonly height: number;
  readonly placed: readonly Placed[];
  /* what is placed again above it where it starts a page */
  readonly heads?: readonly Placed[];
  readonly headHeight?: number;
  readonly breaks?: boolean;
  /* its place from back to front */
  readonly order?: number;
}

/* what stands in a cell of a table; a header beside several rows goes on over them */
interface CellAt {
  readonly item: XmlElement | undefined;
  readonly where: Where;
  readonly x: number;
  readonly width: number;
  readonly joins?: boolean;
  readonly goes?: boolean;
}

class Layout {
  readonly problems = new Map<string, string>();
  readonly #items: ReadonlyMap<string, Item>;
  constructor(
    readonly report: Report,
    readonly root: XmlElement,
    readonly known: Known,
  ) {
    this.#items = report.items;
  }
  #says(item: string, error: unknown): void {
    if (!this.problems.has(item)) {
      this.problems.set(item, error instanceof Error ? error.message : String(error));
    }
  }
  /* a value of an item, or what is there instead where it cannot be worked out */
  #try<T>(item: string, work: () => T, or: T): T {
    try {
      return work();
    } catch (error) {
      this.#says(item, error);
      return or;
    }
  }
  #style(
    key: string,
    among: ReadonlyArray<XmlElement | undefined>,
    where: Where,
  ): (name: string) => string | undefined {
    return name => {
      const said = among.map(one => saidAt(one, `Style/${name}`)).find(one => one !== undefined && one !== '');
      return said === undefined ? undefined : this.#try(key, () => textOfValue(comesTo(said, where)), undefined);
    };
  }
  #dressed(key: string, element: XmlElement, where: Where): Dressed {
    const [first] = runsOf(element);
    const style = this.#style(key, [first?.run, first?.paragraph, element], where);
    const box = this.#style(key, [element], where);
    const isText = element.local === 'Textbox';
    const lines: Partial<Record<'left' | 'right' | 'top' | 'bottom', readonly [number, string]>> = {};
    for (const side of ['Left', 'Right', 'Top', 'Bottom'] as const) {
      const of = (what: string): string | undefined => box(`${side}Border/${what}`) ?? box(`Border/${what}`);
      if ((of('Style') ?? 'None') !== 'None') {
        lines[side.toLowerCase() as 'left'] = [pointsOf(of('Width')) ?? 1, colourOf(of('Color')) ?? '#000000'];
      }
    }
    const weight = style('FontWeight') ?? '';
    const align = (style('TextAlign') ?? '').toLowerCase();
    const valign = (box('VerticalAlign') ?? '').toLowerCase();
    const pad = (side: string): number => pointsOf(box(`Padding${side}`)) ?? 0;
    const fill = colourOf(box('BackgroundColor'));
    return {
      ...PLAIN,
      font: style('FontFamily') ?? '',
      size: pointsOf(style('FontSize')) ?? 10,
      bold: /bold/i.test(weight) || Number(weight) >= 600,
      italic: /italic/i.test(style('FontStyle') ?? ''),
      underline: /underline/i.test(style('TextDecoration') ?? ''),
      colour: colourOf(style('Color')) ?? '#000000',
      ...(fill ? { fill } : {}),
      align: align === 'right' || align === 'center' ? align : 'left',
      valign: valign === 'middle' || valign === 'bottom' ? valign : 'top',
      pad: isText ? { left: pad('Left'), right: pad('Right'), top: pad('Top'), bottom: pad('Bottom') } : PLAIN.pad,
      lines,
    };
  }
  /* what a text box says: its parts one after another, a line for each paragraph; a number goes to the right where the
     report says nothing */
  #said(element: XmlElement, where: Where): { text: string; number: boolean } {
    const old = childOf(element, 'Value');
    const parts = old
      ? [[{ value: textIn(element), format: saidAt(element, 'Style/Format') }]]
      : childrenOf(childOf(element, 'Paragraphs'), 'Paragraph').map(paragraph =>
          childrenOf(childOf(paragraph, 'TextRuns'), 'TextRun').map(run => ({
            value: saidAt(run, 'Value') ?? '',
            format: saidAt(run, 'Style/Format') ?? saidAt(element, 'Style/Format'),
          })),
        );
    const only = parts.length === 1 && parts[0]?.length === 1 ? parts[0][0] : undefined;
    return {
      text: parts.map(line => line.map(one => shownAs(one.value, where, one.format)).join('')).join('\n'),
      number: !!only && typeof comesTo(only.value, where) === 'number',
    };
  }
  /* where the rows of a data region come from: its own data set, or those of what it is in */
  #region(element: XmlElement, where: Where): Where {
    const name = saidAt(element, 'DataSetName');
    const [only] = this.report.data;
    const all =
      name && !(where.rows.length && where.scopes.has(name))
        ? this.known.rowsOf(name)
        : where.rows.length || !only
          ? where.rows
          : this.known.rowsOf(only.name);
    const own = attributeOf(element, 'Name') ?? '';
    const rows = sorted(filtered(all ?? [], childOf(element, 'Filters'), where), sortsIn(element), where);
    return {
      rows,
      region: rows,
      scopes: new Map([...where.scopes, ...(name ? [[name, all ?? []] as const] : []), [own, rows]]),
      report: this.known,
    };
  }

  /* some items in a box, from the top down: what is below something that grew moves on with it */
  flow(items: readonly XmlElement[], where: Where, width: number): Strip[] {
    const done: Array<{ end: number; grown: number }> = [];
    const strips: Strip[] = [];
    const placed = items
      .filter(one => KINDS[one.local])
      .map(one => ({
        one,
        top: pointsOf(saidAt(one, 'Top')) ?? 0,
        high: Math.abs(pointsOf(saidAt(one, 'Height')) ?? 0),
      }))
      .map((entry, at) => ({ ...entry, at, z: Number(saidAt(entry.one, 'ZIndex')) || 0 }))
      .sort((a, b) => a.top - b.top || a.at - b.at);
    const order = new Map([...placed].sort((a, b) => a.z - b.z || a.at - b.at).map((entry, at) => [entry, at]));
    for (const entry of placed) {
      const { one, top, high } = entry;
      const moved = Math.max(0, ...done.filter(before => before.end <= top + 0.5).map(before => before.grown));
      const own = this.item(one, where, { x: pointsOf(saidAt(one, 'Left')) ?? 0, y: top + moved, width, height: high });
      const end = Math.max(top + moved, ...own.map(strip => strip.y + strip.height));
      done.push({ end: top + high, grown: own.length ? end - (top + high) : moved - high });
      strips.push(...own.map(strip => ({ ...strip, order: order.get(entry) ?? 0 })));
    }
    return strips;
  }
  /* what some strips place, from back to front */
  static stacked(strips: readonly Strip[]): Placed[] {
    return [...strips].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).flatMap(strip => strip.placed);
  }
  /* one item where it lies: in one strip, or a table in one for each of its rows */
  item(element: XmlElement, where: Where, at: Box, cell = false): Strip[] {
    const key = attributeOf(element, 'Name') ?? '';
    if (this.#try(key, () => isHidden(saidAt(element, 'Visibility/Hidden'), where), false)) {
      return [];
    }
    const wide = cell ? at.width : (pointsOf(saidAt(element, 'Width')) ?? 0);
    const tall = cell ? at.height : (pointsOf(saidAt(element, 'Height')) ?? 0);
    const box: Box = { x: at.x + Math.min(0, wide), y: at.y, width: Math.abs(wide), height: Math.abs(tall) };
    const breaks = /^(?:Start|StartAndEnd)$/.test(saidAt(element, 'PageBreak/BreakLocation') ?? '');
    const one = (placed: readonly Placed[], height = box.height): Strip[] => [
      { y: box.y, height, placed, ...(breaks ? { breaks } : {}) },
    ];
    const look = this.#dressed(key, element, where);
    switch (element.local) {
      case 'Textbox': {
        const said = this.#try(key, () => this.#said(element, where), { text: '#Error', number: false });
        const own = said.number && !this.#hasAlign(element) ? { ...look, align: 'right' as const } : look;
        const grows = (saidAt(element, 'CanGrow') ?? 'true').toLowerCase() === 'true';
        const text = placedText(key, said.text, box, own, grows);
        return one([text], text.box.height);
      }
      case 'Rectangle': {
        const inner = this.flow(elementsOf(childOf(element, 'ReportItems') ?? element), where, box.width);
        const height = Math.max(box.height, ...inner.map(strip => strip.y + strip.height));
        const around: Placed = { key, kind: 'box', box: { ...box, height }, look };
        return one([around, ...Layout.stacked(inner).map(item => shifted(item, box.x, box.y))], height);
      }
      case 'Line': {
        const down = tall < 0;
        const line = {
          ...look,
          lines: {
            top: look.lines.top ?? ([pointsOf(saidAt(element, 'Style/Border/Width')) ?? 1, '#000000'] as const),
          },
        };
        return one([{ key, kind: 'line', box, look: line, ...(down !== wide < 0 ? { rises: true } : {}) }]);
      }
      case 'Image': {
        const source = this.#try(key, () => this.#picture(element, where), undefined);
        return one([{ key, kind: 'image', box, look, ...(source ? { source } : {}) }]);
      }
      case 'Chart':
      case 'GaugePanel': {
        const said = this.#items.get(key)?.chart;
        const chart = said && this.#try(key, () => plotted(element, said, this.#region(element, where)), undefined);
        return one([
          chart ? { key, kind: 'chart', box, look, chart } : { key, kind: 'note', box, look, lines: ['#Error'] },
        ]);
      }
      case 'Tablix':
        return this.#table(key, element, where, box, look, breaks);
      default:
        return one([
          { key, kind: 'note', box, look, lines: [`${KINDS[element.local]?.[1] ?? 'This'} is not shown in Plicea.`] },
        ]);
    }
  }
  #hasAlign(element: XmlElement): boolean {
    const [first] = runsOf(element);
    const said = saidAt(first?.paragraph, 'Style/TextAlign') ?? saidAt(element, 'Style/TextAlign') ?? 'General';
    return !/^(?:General|Default)?$/.test(said);
  }
  #picture(element: XmlElement, where: Where): string | undefined {
    const value = textOfValue(comesTo(saidAt(element, 'Value'), where));
    if (saidAt(element, 'Source') !== 'Embedded') {
      return value || undefined;
    }
    const kept = childrenOf(childOf(this.root, 'EmbeddedImages'), 'EmbeddedImage').find(
      one => attributeOf(one, 'Name') === value,
    );
    const bytes = saidAt(kept, 'ImageData')?.replace(/\s+/g, '');
    return bytes ? `data:${saidAt(kept, 'MIMEType') ?? 'image/png'};base64,${bytes}` : undefined;
  }

  /* a table: its members once for each group, and a cell where a row and a column meet */
  #table(key: string, element: XmlElement, around: Where, box: Box, look: Dressed, breaks: boolean): Strip[] {
    const grid = gridOf(element);
    const region = this.#try(key, () => this.#region(element, around), { ...around, rows: [] });
    interface Leaf {
      readonly index: number;
      readonly where: Where;
      readonly headers: ReadonlyArray<{
        readonly item?: XmlElement;
        readonly size: number;
        readonly of: string;
        readonly where: Where;
      }>;
      readonly repeats: boolean;
      readonly breaks: boolean;
    }
    const count = (members: readonly Member[]): number =>
      members.reduce((all, one) => all + (one.members.length ? count(one.members) : 1), 0);
    let left = MOST_ROWS;
    const expanded = (
      members: readonly Member[],
      where: Where,
      from: number,
      path: string,
      headers: Leaf['headers'],
    ): Leaf[] => {
      let index = from;
      return members.flatMap((member, m) => {
        const start = index;
        index += member.members.length ? count(member.members) : 1;
        const groups = this.#try(key, () => gathered(member, where), []);
        return groups.flatMap((at, g) => {
          if (left <= 0 || this.#try(key, () => isHidden(member.hidden, at), false)) {
            return [];
          }
          const own = `${path}/${m}.${g}`;
          const next = member.header
            ? [
                ...headers,
                {
                  size: member.header.size,
                  of: own,
                  where: at,
                  ...(member.header.item ? { item: member.header.item } : {}),
                },
              ]
            : headers;
          const apart = !!member.group?.breaks && g > 0 && member.group.breaks !== 'End';
          if (!member.members.length) {
            left--;
            return [
              {
                index: start,
                where: at,
                headers: next,
                repeats: member.repeats && !member.group && !path,
                breaks: apart,
              },
            ];
          }
          const inner = expanded(member.members, at, start, own, next);
          return apart ? inner.map((leaf, i) => (i ? leaf : { ...leaf, breaks: true })) : inner;
        });
      });
    };
    const rows = expanded(grid.rows, region, 0, '', []);
    const columns = expanded(grid.columns, region, 0, '', []);
    if (!region.rows.length) {
      const message = this.#try(key, () => comesTo(saidAt(element, 'NoRowsMessage'), around), null);
      if (message) {
        return [{ y: box.y, height: box.height, placed: [placedText(key, textOfValue(message), box, look, true)] }];
      }
    }
    const [across, down] = [headerSizes(grid.rows), headerSizes(grid.columns)];
    const sum = (sizes: readonly number[]): number => sizes.reduce((all, one) => all + one, 0);
    const inside = sum(across);
    const widths = columns.map(one => grid.widths[one.index] ?? 72);
    const total = inside + sum(widths);
    /* one row of cells, as high as the highest of them grew */
    const row = (cells: readonly CellAt[], height: number): { height: number; placed: Placed[] } => {
      const made = cells.map(cell => {
        if (!cell.item) {
          return [];
        }
        const placed = this.item(cell.item, cell.where, { x: cell.x, y: 0, width: cell.width, height }, true).flatMap(
          strip => strip.placed,
        );
        /* a header beside several rows says what it says at the first, and goes on without a line between */
        return cell.joins || cell.goes
          ? placed.map(one => {
              const { top, bottom, ...sides } = one.look.lines;
              return {
                ...one,
                ...(cell.joins ? { lines: [] } : {}),
                look: {
                  ...one.look,
                  lines: {
                    ...sides,
                    ...(top && !cell.joins ? { top } : {}),
                    ...(bottom && !cell.goes ? { bottom } : {}),
                  },
                },
              };
            })
          : placed;
      });
      const high = Math.max(height, ...made.flat().map(one => one.box.y + one.box.height));
      return {
        height: high,
        placed: made.flatMap(cell =>
          cell.map((one, i) =>
            i === 0 && (one.kind === 'text' || one.kind === 'box')
              ? { ...one, box: { ...one.box, height: high } }
              : one,
          ),
        ),
      };
    };
    const strips: Array<{ height: number; placed: Placed[]; repeats: boolean; breaks: boolean }> = [];
    /* the headers of the columns, with the corner before them */
    down.forEach((height, level) => {
      let x = inside;
      const cells: CellAt[] = [];
      let from = 0;
      (grid.corner[level] ?? []).forEach(cell => {
        const width = sum(across.slice(from, from + cell.over));
        cells.push({ item: cell.item, where: region, x: sum(across.slice(0, from)), width });
        from += cell.over;
      });
      for (let at = 0; at < columns.length;) {
        const own = columns[at]?.headers[level];
        let to = at + 1;
        while (own && columns[to]?.headers[level]?.of === own.of) {
          to++;
        }
        const width = sum(widths.slice(at, to));
        if (own) {
          cells.push({ item: own.item, where: own.where, x, width });
        }
        x += width;
        at = to;
      }
      strips.push({ ...row(cells, height), repeats: true, breaks: false });
    });
    rows.forEach((leaf, r) => {
      const cells: CellAt[] = [];
      leaf.headers.forEach((header, level) => {
        cells.push({
          item: header.item,
          where: header.where,
          x: sum(across.slice(0, level)),
          width: header.size,
          joins: rows[r - 1]?.headers[level]?.of === header.of,
          goes: rows[r + 1]?.headers[level]?.of === header.of,
        });
      });
      let x = inside;
      const line = grid.cells[leaf.index] ?? [];
      for (let at = 0; at < columns.length; at++) {
        const column = columns[at];
        const cell = column && line[column.index];
        const over = Math.min(cell?.over ?? 1, columns.length - at);
        const width = sum(widths.slice(at, at + over));
        if (column && cell) {
          cells.push({ item: cell.item, where: this.#meet(leaf.where, column.where, region), x, width });
        }
        x += width;
        at += over - 1;
      }
      strips.push({ ...row(cells, grid.heights[leaf.index] ?? 18), repeats: leaf.repeats, breaks: leaf.breaks });
    });
    const heads = strips.slice(
      0,
      strips.findIndex(one => !one.repeats) === -1 ? 0 : strips.findIndex(one => !one.repeats),
    );
    const headHeight = sum(heads.map(one => one.height));
    let y = 0;
    const headPlaced = heads.flatMap(one => {
      const placed = one.placed.map(item => shifted(item, box.x, y));
      y += one.height;
      return placed;
    });
    y = 0;
    return strips.map((strip, at): Strip => {
      const top = box.y + y;
      y += strip.height;
      const behind: Placed[] = look.fill
        ? [
            {
              key,
              kind: 'box',
              box: { x: box.x, y: top, width: total, height: strip.height },
              look: { ...PLAIN, fill: look.fill },
            },
          ]
        : [];
      return {
        y: top,
        height: strip.height,
        placed: [...behind, ...strip.placed.map(item => shifted(item, box.x, top))],
        ...(at >= heads.length && heads.length ? { heads: headPlaced, headHeight } : {}),
        ...(strip.breaks || (at === 0 && breaks) ? { breaks: true } : {}),
      };
    });
  }
  /* what holds in a cell: the rows that are in both its row and its column */
  #meet(row: Where, column: Where, region: Where): Where {
    if (column.rows === region.rows) {
      return row;
    }
    const among = new Set(column.rows);
    const rows: readonly Row[] = row.rows === region.rows ? column.rows : row.rows.filter(one => among.has(one));
    return { ...row, rows, scopes: new Map([...column.scopes, ...row.scopes]) };
  }
}

/* the strips of a body on as many pages as they take: one that does not fit goes to the next, with what is below it */
function paged(strips: readonly Strip[], room: number): Placed[][] {
  const pages: Strip[][] = [[]];
  let from = 0;
  let extra = 0;
  for (const strip of [...strips].sort((a, b) => a.y - b.y)) {
    const top = strip.y - from + extra;
    const fits = top + strip.height <= room + 0.5;
    if ((!fits && top > 0.5) || (strip.breaks && strip.y > 0.5 && pages.at(-1)?.length)) {
      if (pages.length >= MOST_PAGES) {
        break;
      }
      pages.push([]);
      from = strip.y;
      extra = 0;
      if (strip.heads && (strip.headHeight ?? 0) < room / 2) {
        pages.at(-1)?.push({ y: 0, height: 0, placed: strip.heads, order: strip.order ?? 0 });
        extra = strip.headHeight ?? 0;
      }
    }
    pages.at(-1)?.push({ ...strip, placed: strip.placed.map(one => shifted(one, 0, extra - from)) });
  }
  return pages.map(page => Layout.stacked(page));
}

/** A report laid out on its pages. */
export function layRdl(report: Report, _files?: Files): Laid {
  const { root } = readXml(report.text);
  if (report.fault || !root) {
    return { pages: [], problems: [], cut: false };
  }
  const { page } = report;
  const sectionOf = (key: string): XmlElement | undefined => sectionIn(root, key);
  const high = (key: string): number => (sectionOf(key) ? (pointsOf(saidAt(sectionOf(key), 'Height')) ?? 0) : 0);
  const itemsIn = (key: string): XmlElement[] =>
    elementsOf(childOf(sectionOf(key), 'ReportItems') ?? { ...root, children: [] });
  const wide = page.width - page.left - page.right;
  const room = Math.max(36, page.height - page.top - page.bottom - high(HEADER) - high(FOOTER));
  const layout = new Layout(report, root, knownOf(report, new Map()));
  const body = paged(layout.flow(itemsIn(BODY), everywhere(layout.known), wide), room);
  const isOn = (key: string, at: number): boolean => {
    const element = sectionOf(key);
    const first = saidAt(element, 'PrintOnFirstPage')?.toLowerCase() !== 'false';
    const last = saidAt(element, 'PrintOnLastPage')?.toLowerCase() !== 'false';
    return !!element && (at > 0 || first || body.length === 1) && (at < body.length - 1 || last || body.length === 1);
  };
  const fill = colourOf(
    saidAt(under(root, 'ReportSections/ReportSection/Page') ?? childOf(root, 'Page'), 'Style/BackgroundColor'),
  );
  const pages = body.map((placed, at): PageLaid => {
    const globals = new Map<string, Value>([
      ['pagenumber', at + 1],
      ['totalpages', body.length],
    ]);
    const known: Known = {
      ...layout.known,
      globals: new Map([
        ...layout.known.globals,
        ...globals,
        ['overallpagenumber', at + 1],
        ['overalltotalpages', body.length],
      ]),
    };
    const own = new Layout(report, root, known);
    const strip = (key: string, y: number): Placed[] =>
      isOn(key, at)
        ? Layout.stacked(own.flow(itemsIn(key), everywhere(known), wide)).map(item => shifted(item, page.left, y))
        : [];
    const found = [
      ...(fill
        ? [
            {
              key: '',
              kind: 'box' as const,
              box: { x: 0, y: 0, width: page.width, height: page.height },
              look: { ...PLAIN, fill },
            },
          ]
        : []),
      ...strip(HEADER, page.top),
      ...placed.map(item => shifted(item, page.left, page.top + high(HEADER))),
      ...strip(FOOTER, page.height - page.bottom - high(FOOTER)),
    ];
    for (const [item, message] of own.problems) {
      layout.problems.set(item, message);
    }
    return { width: page.width, height: page.height, placed: found };
  });
  return {
    pages,
    problems: [...layout.problems].map(([item, message]) => ({ item, message })),
    cut: pages.length >= MOST_PAGES,
  };
}
/** What a chart shows where it is designed, of all the rows of its data set. */
export function chartShown(report: Report, key: string): ReturnType<typeof plotted> | undefined {
  const { root } = readXml(report.text);
  const said = report.items.get(key)?.chart;
  if (!root || !said) {
    return undefined;
  }
  const known = knownOf(report, new Map());
  const element = [HEADER, BODY, FOOTER]
    .map(one => sectionIn(root, one))
    .flatMap(one => (one ? found(one, key) : []))[0];
  const rows = known.rowsOf(said.data || (report.data[0]?.name ?? '')) ?? [];
  return element && plotted(element, said, { rows, region: rows, scopes: new Map([[said.data, rows]]), report: known });
}
const found = (element: XmlElement, key: string): XmlElement[] =>
  (element.local === 'Chart' || element.local === 'GaugePanel') && attributeOf(element, 'Name') === key
    ? [element]
    : elementsOf(element).flatMap(one => found(one, key));
