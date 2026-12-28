/* Fills the bands of a report with the values of a row, as JasperReports does. */
import { type XmlElement, textOf } from '../../../../libraries/library-xml/0.0.1/public';
import {
  type Box,
  type Placed,
  attributeOf,
  childOf,
  placedText,
  saidAt,
  textOfValue,
  under,
} from '../../../../libraries/library-report/0.0.1/public';
import { type Where, comesTo } from './evaluate';
import { type Later, type Put, type Strip, plain, put, settled } from './strips';
import { Run } from './runs';
import { type TableRow, columnsOf } from './reading/read';
import { KINDS, componentOf, imagePath, itemsIn, kindOf, slotIn, textPath } from './reading/dialect-items';
import { dressed } from './style';
import { pictureIn } from './reading/read-jrxml';
import { isExpression, javaIn } from './expression';
import { FillerValues } from './filler/filler-values';

/* Lays the items of a band out in a strip, with the values of the row it is filled for. */
export class Filler extends FillerValues {
  static stacked(strips: readonly Strip[]): Put[] {
    return [...strips].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).flatMap(strip => strip.placed);
  }
  /* one item where it lies: in one strip, or a table in one for each of its rows */
  override item(element: XmlElement, key: string, where: Where, box: Box): Strip[] {
    const one = (placed: readonly Put[], height = box.height): Strip[] => [{ y: box.y, height, placed }];
    const lookAt = (at: Where): Placed['look'] =>
      this.try(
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
        const placed = this.timed(element, where, at =>
          placedText(
            key,
            this.try(key, () => this.words(element, at), '#Error'),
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
          this.timed(element, where, at => {
            const source = this.try(key, () => this.picture(element, at), '');
            return { key, kind: 'image', box, look, ...(source ? { source } : {}) };
          }),
        ]);
      case 'chart':
      case 'spiderChart':
        return one([
          this.timed(element, where, at => {
            const chart = item && this.try(key, () => this.charted(element, item, at), undefined);
            return chart
              ? { key, kind: 'chart', box, look, chart }
              : { key, kind: 'note', box, look, lines: ['#Error'] };
          }),
        ]);
      case 'table':
        return this.try(
          key,
          () => this.table(element, key, where, box, look),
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
  private picture(element: XmlElement, where: Where): string {
    const source = pictureIn(saidAt(element, imagePath(element)));
    return isExpression(source) ? textOfValue(comesTo(javaIn(source), where)) : source;
  }
  /* a table: its columns, with a row for each row of its data set, and those of its groups between */
  private table(element: XmlElement, key: string, around: Where, box: Box, look: Placed['look']): Strip[] {
    const table = columnsOf(element);
    if (!table) {
      return [];
    }
    const { held, name, parameters } = this.run(childOf(table.element, 'datasetRun'), around);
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
            look: this.try(key, () => dressed(this.root, cell.cell, where), look),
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
