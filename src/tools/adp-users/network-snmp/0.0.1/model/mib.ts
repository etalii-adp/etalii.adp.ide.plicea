/* What the numbers of a device are called and what their values are: the objects the tool knows (catalogue.ts) with those
   a document read from MIB files, and the ways a person and the agent name one: sysName.0, ifAlias.3, or the number. */
import type { MibObject, SettableForm, SnmpDocument, ValueForm } from '../document';
import { catalogue } from './catalogue';
import { after, compareOids, isOid, isUnder, oidOf, parentOf } from './oid';

export interface Mib {
  readonly objects: readonly MibObject[];
  /** the object a number is of: itself, or the nearest one above it */
  readonly of: (oid: string) => MibObject | undefined;
  readonly named: (name: string) => MibObject | undefined;
  readonly at: (oid: string) => MibObject | undefined;
  /** the objects right under a number */
  readonly under: (oid: string) => readonly MibObject[];
}
/** The objects of a document: those of its MIB files count before the tool's own of the same number. */
export function mibOf(doc: Pick<SnmpDocument, 'objects'>): Mib {
  const byOid = new Map<string, MibObject>(catalogue().map(one => [one.oid, one]));
  const byName = new Map<string, MibObject>(catalogue().map(one => [one.name.toLowerCase(), one]));
  for (const one of doc.objects ?? []) {
    byOid.set(one.oid, one);
    byName.set(one.name.toLowerCase(), one);
  }
  const objects = [...byOid.values()].sort((a, b) => compareOids(a.oid, b.oid));
  const of = (oid: string): MibObject | undefined => {
    for (let number = oid; number; number = parentOf(number)) {
      const found = byOid.get(number);
      if (found) {
        return found;
      }
    }
    return undefined;
  };
  let children: Map<string, MibObject[]> | undefined;
  const under = (oid: string): readonly MibObject[] => {
    if (!children) {
      children = new Map();
      for (const one of objects) {
        const parent = of(parentOf(one.oid))?.oid ?? '';
        const listed = children.get(parent);
        if (listed) {
          listed.push(one);
        } else {
          children.set(parent, [one]);
        }
      }
    }
    return children.get(oid) ?? [];
  };
  return { objects, of, named: name => byName.get(name.trim().toLowerCase()), at: oid => byOid.get(oid), under };
}

/** What a number is called: ifDescr.2, or the number itself where nothing above it is known. */
export function calledAs(mib: Mib, oid: string): string {
  const object = mib.of(oid);
  return !object ? oid : object.oid === oid ? object.name : `${object.name}.${after(oid, object.oid)}`;
}
/** Whether an object has a value of its own in a device, rather than being a group, a table or a row. */
export const hasValue = (object: Pick<MibObject, 'is'> | undefined): boolean =>
  !!object?.is && object.is !== 'table' && object.is !== 'row';
/** Whether an object is a column of a table. */
export const isColumn = (mib: Mib, object: MibObject): boolean => mib.at(parentOf(object.oid))?.is === 'row';
/** The number a person means: a number, a name with what comes after it, or the name of an object that is there once,
    whose number ends in 0. Throws, in words, where nothing has that name. */
export function numbered(mib: Mib, said: string, instance = true): string {
  const trimmed = said.trim();
  if (isOid(trimmed)) {
    return oidOf(trimmed) ?? trimmed;
  }
  /* a module may stand before the name, as in IF-MIB::ifAlias.3 */
  const text = trimmed.slice(trimmed.lastIndexOf(':') + 1);
  const dot = text.indexOf('.');
  const name = dot < 0 ? text : text.slice(0, dot);
  const rest = dot < 0 ? '' : text.slice(dot);
  const object = mib.named(name);
  if (!object || (rest && !isOid(rest))) {
    throw new Error(
      `"${said}" is neither the name of an object nor a number, as 1.3.6.1.2.1.1.5.0. Import the MIB file of its maker to use its names.`,
    );
  }
  if (rest || !instance || !hasValue(object)) {
    return `${object.oid}${rest}`;
  }
  if (isColumn(mib, object)) {
    throw new Error(`${object.name} is there for every row of its table: say which one, as ${object.name}.1.`);
  }
  return `${object.oid}.0`;
}
/** The table an object is or is in. */
export function tableOf(mib: Mib, object: MibObject | undefined): MibObject | undefined {
  let one = object;
  while (one) {
    if (one.is === 'table') {
      return one;
    }
    const parent = mib.at(parentOf(one.oid));
    one = parent && isUnder(one.oid, parent.oid) ? parent : undefined;
  }
  return undefined;
}
/** The columns of a table that can be read. */
export const columnsOf = (mib: Mib, table: MibObject): MibObject[] =>
  mib
    .under(table.oid)
    .flatMap(row => mib.under(row.oid))
    .filter(one => hasValue(one) && one.access !== 'none');

/** The type a value of an object is set as; undefined where it cannot be set. */
export function settingType(object: MibObject | undefined): SettableForm | undefined {
  switch (object?.is) {
    case 'integer':
    case 'text':
    case 'hex':
    case 'oid':
    case 'address':
    case 'gauge':
    case 'ticks':
      return object.is;
    case 'mac':
    case 'moment':
      return 'hex';
    case undefined:
    default:
      return undefined;
  }
}
/** The type a setting is given: what its object says, else that of the value a device has now, else what its text looks
    like. */
export const typeFor = (object: MibObject | undefined, now: ValueForm | undefined, text: string): SettableForm =>
  /* octets that are no readable text now are written as octets, whatever the object says of them */
  (now === 'hex' ? now : settingType(object)) ??
  (now === 'integer' || now === 'oid' || now === 'address' || now === 'gauge' || now === 'ticks'
    ? now
    : now === undefined && /^-?\d+$/.test(text.trim())
      ? 'integer'
      : 'text');
/** What an object is, in a few words, as the agent and a person read it. */
export function objectSaid(object: MibObject): string {
  const parts = [
    object.is ?? 'group',
    object.access === 'write' ? 'can be changed' : object.access === 'read' ? 'can be read' : '',
    object.values ? `is ${object.values}` : '',
    object.unit ? `in ${object.unit}` : '',
    object.index ? `known by ${object.index}` : '',
  ];
  return `${object.name} (${object.oid}): ${parts.filter(Boolean).join(', ')}. ${object.about ?? ''}`.trim();
}
