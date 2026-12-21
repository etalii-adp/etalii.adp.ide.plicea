/* The changes of a sheet of mathematics that the designer, the Toolbox, the Properties and the agent share (etalii.adp
   spec 121, FR-047, tool parity): every one is a sheet in and a sheet out (library-math's sheet.ts), written back into
   the file by splices of the rows that changed (write.ts). A file that is not well-formed is refused: it is changed in
   its text alone (FR-042). */
import {
  formulaOfLinear,
  readXml,
  rowAt,
  rowOfNodes,
  withRowAt,
  type Item,
  type Path,
  type Row,
  type Sheet,
} from '../../../../libraries/library-math/0.0.1/public';
import { readMml } from './read';
import { written } from './write';
import { present } from '../../../../../core/platform/present';

/** A formula from what a person or the agent wrote: MathML where it starts with <, else linear text (a subset of
    LaTeX, as x^2 + \frac{1}{2}). */
export function formulaFrom(text: string): Item[] {
  const source = text.trim();
  if (!source.startsWith('<')) {
    return formulaOfLinear(source);
  }
  const read = readXml(
    source.includes('xmlns') ? source : source.replace(/^<(\w+)/, '<$1 xmlns="http://www.w3.org/1998/Math/MathML"'),
  );
  if (!read.root) {
    throw new Error(`The MathML is not well-formed: ${read.fault?.message ?? 'no element'}.`);
  }
  return rowOfNodes(read.root.local === 'math' ? read.root.children : [read.root], read.text);
}

/** Changes the sheet of a file by an operation, and answers the text it is then with what the operation answered. */
export function edited<R>(
  text: string,
  operation: (sheet: Sheet) => { sheet: Sheet; made?: R },
): { text: string; made: R | undefined } {
  const read = readMml(text);
  if (read.form === 'fault') {
    throw new Error(
      `The file is not well-formed XML (${read.findings[0]?.message ?? 'a fault'}), so it is changed in its text only.`,
    );
  }
  const done = operation(read.sheet);
  return { text: written(read, done.sheet), made: done.made };
}

/** A path into a formula from the agent's list of whole numbers: item, slot, item, slot. */
export function pathOfNumbers(numbers: readonly number[]): Path {
  if (numbers.length % 2) {
    throw new Error('A path is pairs of whole numbers: the place of a box in its row, and the slot of it.');
  }
  const path: Array<[number, number]> = [];
  for (let at = 0; at < numbers.length; at += 2) {
    path.push([present(numbers[at], 'numbers[at]'), present(numbers[at + 1], 'numbers[at + 1]')]);
  }
  return path;
}

/** A formula with a range of one of its rows replaced by other items. */
export function replacedIn(formula: Row, path: Path, start: number, end: number, items: readonly Item[]): Row {
  const row = rowAt(formula, path);
  if (!row) {
    throw new Error('The path leads to no row of the formula: read_formula with as "tree" lists the paths.');
  }
  if (start < 0 || end > row.length || start > end) {
    throw new Error(`The row has ${row.length} items: start and end are from 0 to ${row.length}, start not after end.`);
  }
  return withRowAt(formula, path, one => [...one.slice(0, start), ...items, ...one.slice(end)]);
}

/** A formula with an attribute of one item set, or taken away where the value is empty. */
export function withAttribute(formula: Row, path: Path, at: number, name: string, value: string): Row {
  const row = rowAt(formula, path);
  const item = row?.[at];
  if (!item || item.kind === 'raw') {
    throw new Error('There is no token or box at that place: read_formula with as "tree" lists them.');
  }
  return withRowAt(formula, path, one =>
    one.map((each, n) => {
      if (n !== at || each.kind === 'raw') {
        return each;
      }
      const { [name]: _gone, ...rest } = each.attributes;
      return { ...each, attributes: value ? { ...rest, [name]: value } : rest };
    }),
  );
}

/** The item at a place of a formula, where there is one. */
export const itemAt = (formula: Row, path: Path, at: number): Item | undefined => rowAt(formula, path)?.[at];

/** The tree of a formula in words, with the path of each row, for the agent to name a part by. */
export function treeOf(formula: Row, path: Path = [], depth = 0): string[] {
  const lines: string[] = [];
  const pad = '  '.repeat(depth);
  formula.forEach((item, at) => {
    const place = `[${[...path.flat(), at].join(',')}]`;
    if (item.kind === 'token') {
      lines.push(
        `${pad}${place} ${item.tag} "${item.text}"${item.fn ? ' (function)' : ''}${attributesSaid(item.attributes)}`,
      );
    } else if (item.kind === 'raw') {
      lines.push(`${pad}${place} ${item.name} (kept as written)`);
    } else {
      lines.push(
        `${pad}${place} ${item.shape}${item.open ? ` ${item.open}${item.close ?? ''}` : ''}${attributesSaid(item.attributes)}`,
      );
      item.slots.forEach((slot, s) => {
        lines.push(
          `${pad}  slot ${s} (path ${JSON.stringify([...path.flat(), at, s])}):${slot.length ? '' : ' empty'}`,
        );
        lines.push(...treeOf(slot, [...path, [at, s]], depth + 2));
      });
    }
  });
  return lines;
}
const attributesSaid = (attributes: Readonly<Record<string, string>>): string => {
  const pairs = Object.entries(attributes);
  return pairs.length ? ` {${pairs.map(([name, value]) => `${name}=${value}`).join(', ')}}` : '';
};
