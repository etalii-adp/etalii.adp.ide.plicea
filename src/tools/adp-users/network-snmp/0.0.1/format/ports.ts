/* The interfaces of a device as its values say them (IF-MIB): one row for each, with how fast it receives and sends made
   of two readings of its counters. Those of 64 bits are used where the device has them, since one of 32 goes round in
   seconds on a fast line. */
import type { Held } from '../document';
import { after, compareOids, isUnder } from './oid';
import { numberOf, rateOf, type Value } from './values';
import { nonEmpty, nth } from '../../../../../core/platform/present';

const IF = '1.3.6.1.2.1.2.2.1';
const IFX = '1.3.6.1.2.1.31.1.1.1';
/** The columns that are read of every interface, by what they are to a row. */
export const PORT = {
  descr: `${IF}.2`,
  type: `${IF}.3`,
  mtu: `${IF}.4`,
  speed: `${IF}.5`,
  mac: `${IF}.6`,
  admin: `${IF}.7`,
  oper: `${IF}.8`,
  inOctets: `${IF}.10`,
  inErrors: `${IF}.14`,
  outOctets: `${IF}.16`,
  outErrors: `${IF}.20`,
  name: `${IFX}.1`,
  inOctets64: `${IFX}.6`,
  outOctets64: `${IFX}.10`,
  speedM: `${IFX}.15`,
  alias: `${IFX}.18`,
} as const;
export type Column = keyof typeof PORT;
/** The tables the interfaces are read from. */
export const PORT_TABLES = ['1.3.6.1.2.1.2.2', '1.3.6.1.2.1.31.1.1'] as const;
/* what of an interface goes on changing, and is read again and again */
const LIVE: readonly Column[] = [
  'admin',
  'oper',
  'inOctets',
  'outOctets',
  'inOctets64',
  'outOctets64',
  'inErrors',
  'outErrors',
  'alias',
];

export type Lamp = 'up' | 'down' | 'off' | 'other';
export interface Port {
  readonly index: string;
  readonly name: string;
  readonly descr: string;
  readonly alias?: string | undefined;
  readonly mac?: string | undefined;
  readonly mtu?: number | undefined;
  readonly type?: string | undefined;
  readonly admin?: string | undefined;
  readonly oper?: string | undefined;
  /** what its lamp shows: up, down, switched off, or one of the rarer states */
  readonly lamp: Lamp;
  /** in bits a second; 0 where the device does not say it */
  readonly speed: number;
  readonly errors: number;
  /** whether it is a socket on the device, rather than something its system made */
  readonly isSocket: boolean;
}
export type Values = ReadonlyMap<string, Held>;
const ETHERNET = '6';
const UP = '1';
const DOWN = '2';

/** The interfaces of a device, in the order of their numbers. */
export function portsOf(values: Values): Port[] {
  const indexes = new Set<string>();
  for (const oid of values.keys()) {
    if (isUnder(oid, PORT.descr) || isUnder(oid, PORT.oper)) {
      indexes.add(after(oid, isUnder(oid, PORT.descr) ? PORT.descr : PORT.oper));
    }
  }
  const at = (column: Column, index: string): Value | undefined => {
    const found = values.get(`${PORT[column]}.${index}`);
    return found?.type === 'none' ? undefined : found;
  };
  return [...indexes].sort(compareOids).map(index => {
    const admin = at('admin', index)?.value;
    const oper = at('oper', index)?.value;
    const fast = numberOf(at('speedM', index)) ?? 0;
    const type = at('type', index)?.value;
    const descr = at('descr', index)?.value ?? '';
    return {
      index,
      name: nonEmpty(at('name', index)?.value) ?? nonEmpty(descr) ?? `Interface ${index}`,
      descr,
      alias: at('alias', index)?.value,
      mac: at('mac', index)?.value,
      mtu: numberOf(at('mtu', index)),
      type,
      admin,
      oper,
      lamp: admin === DOWN ? 'off' : oper === UP ? 'up' : oper === DOWN ? 'down' : 'other',
      speed: fast ? fast * 1e6 : (numberOf(at('speed', index)) ?? 0),
      errors: (numberOf(at('inErrors', index)) ?? 0) + (numberOf(at('outErrors', index)) ?? 0),
      isSocket: type === ETHERNET,
    };
  });
}
/** The objects of the interfaces that are read again: those the device has. */
export const liveOids = (values: Values, ports: readonly Port[]): string[] =>
  ports.flatMap(port => LIVE.map(column => `${PORT[column]}.${port.index}`)).filter(oid => values.has(oid));

/** One reading of a value: when, in milliseconds, and what it was. */
export interface Sample {
  readonly at: number;
  readonly value: Value;
}
export type Samples = ReadonlyMap<string, readonly Sample[]>;
export interface Point {
  readonly at: number;
  readonly value: number;
}
/** How fast a counter rose between each two readings of it, times a factor. */
export const ratesOf = (samples: readonly Sample[] | undefined, times = 1): Point[] =>
  (samples ?? []).flatMap((one, at, all) => {
    const rate = at ? rateOf(nth(all, at - 1), one) : undefined;
    return rate === undefined ? [] : [{ at: one.at, value: rate * times }];
  });
/** The numbers a value was, over time. */
export const numbersOf = (samples: readonly Sample[] | undefined): Point[] =>
  (samples ?? []).flatMap(one => {
    const value = numberOf(one.value);
    return value === undefined ? [] : [{ at: one.at, value }];
  });
/** What an interface received and sent over time, in bits a second. */
export function trafficOf(samples: Samples, index: string): { readonly into: Point[]; readonly out: Point[] } {
  const of = (wide: Column, narrow: Column): Point[] => {
    const best = samples.get(`${PORT[wide]}.${index}`);
    return ratesOf(best?.length ? best : samples.get(`${PORT[narrow]}.${index}`), 8);
  };
  return { into: of('inOctets64', 'inOctets'), out: of('outOctets64', 'outOctets') };
}
