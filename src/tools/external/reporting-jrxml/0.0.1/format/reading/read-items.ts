/* Finds the items of a report, its tables among them, each with the key it is known by. */
import type { XmlElement } from '../../../../../libraries/library-xml/0.0.1/public';
import { itemsIn, kindOf, numberIn, slotIn } from './dialect-items';
import {
  type Box,
  type ColumnSaid,
  type TableSaid,
  attributeOf,
  childOf,
} from '../../../../../libraries/library-report/0.0.1/public';
import { columnsOf, textIn } from './read';
import { groupsIn } from '../runs';
import { heldBy } from './data';
import { lookOf } from '../style';
import { perhaps } from '../../../../../../core/platform/present';
import { spoken } from '../expression';
import { isUuid } from '../../disk/values';
import { bandOf, bandsIn } from './dialect';

/** The one text of a cell, where that is all it holds. */
export function textOfCell(cell: XmlElement | undefined): XmlElement | undefined {
  const all = cell ? itemsIn(cell) : [];
  return all.length === 1 && ['staticText', 'textField'].includes(kindOf(all[0] ?? cell ?? NOTHING) ?? '')
    ? all[0]
    : undefined;
}
export const NOTHING: XmlElement = {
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
const ALIGNS = { left: 'left', center: 'center', right: 'right' } as const;
/* What a table element says, where its columns are of the shape Plicea shows. */
export function tableIn(root: XmlElement, item: XmlElement): TableSaid | undefined {
  const table = columnsOf(item);
  const groups = [...new Set((table?.rows ?? []).flatMap(one => one.group || []))];
  if (!table?.plain || groups.length > 1 || table.leaves.some(one => !textOfCell(childOf(one, 'detailCell')))) {
    return undefined;
  }
  const [group] = groups;
  const by = group && groupsIn(heldBy(root, table.data) ?? root).find(one => one.name === group)?.by;
  return {
    data: table.data,
    columns: table.leaves.map((one): ColumnSaid => {
      const cell = textOfCell(childOf(one, 'detailCell')) ?? NOTHING;
      const [head, foot] = [textOfCell(childOf(one, 'columnHeader')), textOfCell(childOf(one, 'columnFooter'))];
      const look = lookOf(root, cell);
      const align = perhaps(ALIGNS[(look.align ?? '').toLowerCase() as keyof typeof ALIGNS]);
      const total = foot ? textIn(foot) : '';
      return {
        header: head ? textIn(head) : '',
        value: textIn(cell),
        width: Number(attributeOf(one, 'width')) || 0,
        ...(align ? { align } : {}),
        ...(look.format ? { format: look.format } : {}),
        ...(total ? { total } : {}),
      };
    }),
    group: spoken(by),
    summary: false,
  };
}

/* ---- the whole of it --------------------------------------------------------------------------------------------------------- */

/* an item of the report as it is written, with its key and where it lies */
export interface Found {
  readonly key: string;
  readonly element: XmlElement;
  readonly section: string;
  readonly within?: string;
  readonly box: Box;
  readonly fixed?: boolean;
  /* whether another item has the same uuid */
  readonly double?: boolean;
}
/** The key an item has by where it stands, where its uuid does not say it. */
export function itemsOf(root: XmlElement): Found[] {
  const all: Found[] = [];
  const taken = new Set<string>();
  const add = (
    element: XmlElement,
    path: string,
    section: string,
    from: { x: number; y: number },
    within?: string,
    fixed?: boolean,
  ): void => {
    const uuid = slotIn(element, 'uuid')?.toLowerCase() ?? '';
    const isOwn = isUuid(uuid) && !taken.has(uuid);
    const key = isOwn ? uuid : `@${path}`;
    taken.add(key);
    const box: Box = {
      x: from.x + numberIn(element, 'x'),
      y: from.y + numberIn(element, 'y'),
      width: numberIn(element, 'width'),
      height: numberIn(element, 'height'),
    };
    all.push({
      key,
      element,
      section,
      box,
      ...(within === undefined ? {} : { within }),
      ...(fixed ? { fixed } : {}),
      ...(isUuid(uuid) && !isOwn ? { double: true } : {}),
    });
    if (kindOf(element) === 'frame') {
      itemsIn(element).forEach((one, at) => {
        add(one, `${path}.${at}`, section, box, key, fixed);
      });
    }
    let y = box.y;
    for (const [r, row] of (columnsOf(element)?.rows ?? []).entries()) {
      for (const [c, cell] of row.cells.entries()) {
        itemsIn(cell.cell).forEach((one, at) => {
          add(one, `${path}.${r}.${c}.${at}`, section, { x: box.x + cell.x, y: y + cell.y }, key, true);
        });
      }
      y += row.height;
    }
  };
  for (const { key } of bandsIn(root)) {
    itemsIn(bandOf(root, key)).forEach((one, at) => {
      add(one, `${key}.${at}`, key, { x: 0, y: 0 });
    });
  }
  return all;
}
/** The element an item of the report is written as, by its key. */
export const elementNamed = (root: XmlElement, key: string): XmlElement | undefined =>
  itemsOf(root).find(one => one.key === key)?.element;

export const whole = (root: XmlElement, name: string, or: number): number => {
  const said = Number(attributeOf(root, name) ?? Number.NaN);
  return Number.isFinite(said) ? said : or;
};
