/* The objects of a device: the tree they are numbered in, those a person looks for, and what the device answered of the
   one that is chosen, as a table where it is one. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useEffect, useState } from 'preact/hooks';
import type { Held, MibObject } from '../../document';
import { calledAs, columnsOf, hasValue, settingType, tableOf, type Mib } from '../../format/mib';
import { after, compareOids, isUnder, parentOf } from '../../format/oid';
import { TREE, type SnmpPage } from '../page';

const MOST_FOUND = 200;
const MOST_ROWS = 300;
export interface Node {
  readonly object: MibObject;
  readonly deep: number;
  /** whether it has others under it, and whether those show */
  readonly opens: boolean;
  readonly isOpen: boolean;
}
/* a table opens at the right, where its columns are, so it has nothing under it in the tree */
const opens = (mib: Mib, object: MibObject): boolean =>
  !hasValue(object) && object.is !== 'table' && mib.under(object.oid).length > 0;
function rowsOf(mib: Mib, open: ReadonlySet<string>, from: readonly MibObject[], deep = 0): Node[] {
  return from.flatMap(object => {
    const has = opens(mib, object);
    const isOpen = has && open.has(object.oid);
    return [
      { object, deep, opens: has, isOpen },
      ...(isOpen ? rowsOf(mib, open, mib.under(object.oid), deep + 1) : []),
    ];
  });
}
const found = (mib: Mib, words: string): Node[] =>
  mib.objects
    .filter(one => one.name.toLowerCase().includes(words) || one.oid.startsWith(words))
    .slice(0, MOST_FOUND)
    .map(object => ({ object, deep: 0, opens: false, isOpen: false }));

export interface Cell {
  readonly oid: string;
  readonly said: string;
  readonly changes: boolean;
}
export interface Grid {
  readonly columns: readonly MibObject[];
  readonly rows: ReadonlyArray<{ readonly index: string; readonly cells: readonly Cell[] }>;
  readonly more: number;
}
/* whether a value of an object can be given another */
const canChange = (object: MibObject | undefined): boolean => object?.access === 'write' && !!settingType(object);
/** A table as the device answered it: a row for each index, a column for each of its objects that has a value. */
export function gridOf(p: SnmpPage, table: MibObject): Grid {
  const under = [...p.values.values()].filter(one => one.type !== 'none' && isUnder(one.oid, table.oid));
  const columns = columnsOf(p.mib, table).filter(column => under.some(one => isUnder(one.oid, column.oid)));
  const indexes = new Set<string>();
  for (const one of under) {
    const column = columns.find(each => isUnder(one.oid, each.oid));
    if (column) {
      indexes.add(after(one.oid, column.oid));
    }
  }
  const all = [...indexes].sort(compareOids);
  return {
    columns,
    rows: all.slice(0, MOST_ROWS).map(index => ({
      index,
      cells: columns.map(column => {
        const oid = `${column.oid}.${index}`;
        return { oid, said: p.saidOf(oid, p.values.get(oid)), changes: canChange(column) };
      }),
    })),
    more: Math.max(0, all.length - MOST_ROWS),
  };
}
export interface Answered {
  readonly held: Held;
  readonly called: string;
  readonly said: string;
  readonly changes: boolean;
}
/** What the device answered under an object, one value after the other. */
export function answeredOf(p: SnmpPage, oid: string): { readonly rows: readonly Answered[]; readonly more: number } {
  const all = [...p.values.values()]
    .filter(one => one.type !== 'none' && (one.oid === oid || isUnder(one.oid, oid)))
    .sort((a, b) => compareOids(a.oid, b.oid));
  return {
    rows: all.slice(0, MOST_ROWS).map(held => ({
      held,
      called: calledAs(p.mib, held.oid),
      said: p.saidOf(held.oid, held),
      changes: canChange(p.mib.of(held.oid)),
    })),
    more: Math.max(0, all.length - MOST_ROWS),
  };
}
/* what Browse is drawn with (useBrowse) */
export interface DrawnBrowse {
  find: string;
  setFind: Dispatch<StateUpdater<string>>;
  nodes: Node[];
  toggle: (oid: string) => void;
  object: MibObject | undefined;
  root: string;
  table: MibObject | undefined;
  read: () => void;
  isReading: boolean;
  isCut: boolean;
}

/** The tree, what is looked for in it, and reading what is chosen. */
export function useBrowse(p: SnmpPage): DrawnBrowse {
  const [find, setFind] = useState('');
  const [reading, setReading] = useState<string | undefined>();
  const [cut, setCut] = useState<string | undefined>();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    /* open down to the one that is chosen, and to where the objects every device has begin */
    const down = new Set<string>();
    for (const from of [p.object, TREE]) {
      for (let oid = from === TREE ? from : parentOf(from); oid; oid = parentOf(oid)) {
        down.add(oid);
      }
    }
    return down;
  });
  const words = find.trim().toLowerCase();
  const object = p.mib.at(p.object) ?? p.mib.of(p.object);
  const table = tableOf(p.mib, object);
  const root = table && object?.is === 'row' ? table.oid : (object?.oid ?? p.object);
  const read = (oid: string): void => {
    setReading(oid);
    p.live
      .walk(oid)
      .then(answer => {
        setCut(answer.cut ? oid : undefined);
      }, p.failed)
      .finally(() => {
        setReading(undefined);
      });
  };
  /* what a click asks of the device is little: one object, one table or the group a device says who it is with */
  const isLittle = hasValue(object) || object?.is === 'table' || object?.is === 'row' || root === '1.3.6.1.2.1.1';
  useEffect(() => {
    if (isLittle && p.live.reaches && p.device?.host) {
      read(root);
    }
  }, [root, p.live.reaches, p.device?.id]);
  return {
    find,
    setFind,
    nodes: words ? found(p.mib, words) : rowsOf(p.mib, open, p.mib.under('')),
    toggle: (oid: string) => {
      setOpen(was => {
        const now = new Set(was);
        if (!now.delete(oid)) {
          now.add(oid);
        }
        return now;
      });
    },
    object,
    root,
    table: object?.is === 'table' || object?.is === 'row' ? table : undefined,
    read: () => {
      read(root);
    },
    isReading: reading !== undefined,
    isCut: cut === root,
  };
}

export const iconOf = (object: MibObject): string =>
  object.is === 'table' || object.is === 'row' ? 'table' : hasValue(object) ? 'tagi' : 'folder';

export const ACCESS = { read: 'can be read', write: 'can be read and changed', none: 'is not read by itself' } as const;
