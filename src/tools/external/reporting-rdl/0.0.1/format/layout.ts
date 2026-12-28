/* Lays the items of a section out with their values, tables and charts included. */
import {
  type Box,
  type Dressed,
  PLAIN,
  type Placed,
  type Row,
  attributeOf,
  childOf,
  placedText,
  saidAt,
  shifted,
  textOfValue,
} from '../../../../libraries/library-report/0.0.1/public';
import { type XmlElement, elementsOf } from '../../../../libraries/library-xml/0.0.1/public';
import type { Where } from './functions';
import { comesTo } from './evaluate';
import { KINDS } from './reading/read-items';
import { pointsOf } from './units';
import { gathered, isHidden } from './rows';
import type { Member } from './members';
import { type CellAt, MOST_ROWS, type Strip } from './strips';
import { plotted } from './plot';
import { gridOf, headerSizes } from './reading/read';
import { LayoutValues } from './layout/layout-values';

/* Lays the items of a report out, with the rows and the parameters it is given. */
export class Layout extends LayoutValues {
  /* what some strips place, from back to front */
  static stacked(strips: readonly Strip[]): Placed[] {
    return [...strips].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).flatMap(strip => strip.placed);
  }
  /* one item where it lies: in one strip, or a table in one for each of its rows */
  override item(element: XmlElement, where: Where, at: Box, cell = false): Strip[] {
    const key = attributeOf(element, 'Name') ?? '';
    if (this.try(key, () => isHidden(saidAt(element, 'Visibility/Hidden'), where), false)) {
      return [];
    }
    const wide = cell ? at.width : (pointsOf(saidAt(element, 'Width')) ?? 0);
    const tall = cell ? at.height : (pointsOf(saidAt(element, 'Height')) ?? 0);
    const box: Box = { x: at.x + Math.min(0, wide), y: at.y, width: Math.abs(wide), height: Math.abs(tall) };
    const breaks = /^(?:Start|StartAndEnd)$/.test(saidAt(element, 'PageBreak/BreakLocation') ?? '');
    const one = (placed: readonly Placed[], height = box.height): Strip[] => [
      { y: box.y, height, placed, ...(breaks ? { breaks } : {}) },
    ];
    const look = this.dressed(key, element, where);
    switch (element.local) {
      case 'Textbox': {
        const said = this.try(key, () => this.said(element, where), { text: '#Error', number: false });
        const own = said.number && !this.hasAlign(element) ? { ...look, align: 'right' as const } : look;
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
        const source = this.try(key, () => this.picture(element, where), undefined);
        return one([{ key, kind: 'image', box, look, ...(source ? { source } : {}) }]);
      }
      case 'Chart':
      case 'GaugePanel': {
        const said = this.items.get(key)?.chart;
        const chart = said && this.try(key, () => plotted(element, said, this.region(element, where)), undefined);
        return one([
          chart ? { key, kind: 'chart', box, look, chart } : { key, kind: 'note', box, look, lines: ['#Error'] },
        ]);
      }
      case 'Tablix':
        return this.table(key, element, where, box, look, breaks);
      default:
        return one([
          { key, kind: 'note', box, look, lines: [`${KINDS[element.local]?.[1] ?? 'This'} is not shown in Plicea.`] },
        ]);
    }
  }
  /* a table: its members once for each group, and a cell where a row and a column meet */
  private table(key: string, element: XmlElement, around: Where, box: Box, look: Dressed, breaks: boolean): Strip[] {
    const grid = gridOf(element);
    const region = this.try(key, () => this.region(element, around), { ...around, rows: [] });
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
        const groups = this.try(key, () => gathered(member, where), []);
        return groups.flatMap((at, g) => {
          if (left <= 0 || this.try(key, () => isHidden(member.hidden, at), false)) {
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
      const message = this.try(key, () => comesTo(saidAt(element, 'NoRowsMessage'), around), null);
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
          cells.push({ item: cell.item, where: this.meet(leaf.where, column.where, region), x, width });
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
  private meet(row: Where, column: Where, region: Where): Where {
    if (column.rows === region.rows) {
      return row;
    }
    const among = new Set(column.rows);
    const rows: readonly Row[] = row.rows === region.rows ? column.rows : row.rows.filter(one => among.has(one));
    return { ...row, rows, scopes: new Map([...column.scopes, ...row.scopes]) };
  }
}
