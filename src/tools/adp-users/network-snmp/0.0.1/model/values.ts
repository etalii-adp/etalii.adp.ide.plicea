/* The values of SNMP as a person reads and writes them. A value is a type and a text; what the text says depends on the
   object it is of (mib.ts), as 1 is up of an interface. */
import type { Held, MibObject, SettableForm, ValueForm } from '../document';
import { oidOf } from './oid';
import { leading } from '../../../../../core/platform/present';

export type Value = Pick<Held, 'type' | 'value'>;
const NUMBERS: ReadonlySet<ValueForm> = new Set(['integer', 'counter', 'gauge', 'ticks', 'counter64']);
export const isNumeric = (value: Pick<Held, 'type'>): boolean => NUMBERS.has(value.type);
export const isCounter = (value: Pick<Held, 'type'>): boolean => value.type === 'counter' || value.type === 'counter64';
/** The number a value is, where it is one. */
export const numberOf = (value: Value | undefined): number | undefined =>
  value && isNumeric(value) ? Number(value.value) : undefined;

/** The names of the values of an object, by their numbers. */
export function namesOf(object: Pick<MibObject, 'values'> | undefined): Map<string, string> {
  const names = new Map<string, string>();
  for (const one of (object?.values ?? '').split(',')) {
    const [name, number] = one.split('=').map(part => part.trim());
    if (name && number) {
      names.set(number, name);
    }
  }
  return names;
}
const TICKS_A_SECOND = 100;
/** A time in hundredths of a second in words: 3 d 4 h 12 min. */
export function ticksSaid(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_A_SECOND);
  const parts = [
    [Math.floor(seconds / 86_400), 'd'],
    [Math.floor(seconds / 3600) % 24, 'h'],
    [Math.floor(seconds / 60) % 60, 'min'],
    [seconds % 60, 's'],
  ] as const;
  const from = parts.findIndex(([count]) => count > 0);
  return from < 0
    ? '0 s'
    : parts
        .slice(from, from + 3)
        .flatMap(([count, unit]) => (count ? [`${count} ${unit}`] : []))
        .join(' ');
}
const byteAt = (hex: string, at: number): number => Number.parseInt(hex.slice(3 * at, 3 * at + 2), 16);
const two = (number: number): string => String(number).padStart(2, '0');
/** The moment eight or eleven octets say, as DateAndTime of SNMPv2-TC writes it; undefined where they say none. */
export function momentSaid(hex: string): string | undefined {
  const size = (hex.length + 1) / 3;
  if (size !== 8 && size !== 11) {
    return undefined;
  }
  const year = byteAt(hex, 0) * 256 + byteAt(hex, 1);
  const [month, day, hour, minute, second] = leading(
    [2, 3, 4, 5, 6].map(at => byteAt(hex, at)),
    5,
  );
  return month < 1 || month > 12 || day < 1 || day > 31
    ? undefined
    : `${year}-${two(month)}-${two(day)} ${two(hour)}:${two(minute)}:${two(second)}`;
}
/** A number with its digits in threes. */
export const grouped = (text: string): string => {
  const parts: string[] = [];
  for (let end = text.length; end > 0; end -= 3) {
    parts.unshift(text.slice(Math.max(0, end - 3), end));
  }
  return parts.join('\u202f');
};

/** A value as a person reads it, by what its object says of it. */
export function said(value: Value, object?: Pick<MibObject, 'values' | 'is' | 'unit'>): string {
  if (value.type === 'none') {
    return 'not there';
  }
  if (value.type === 'ticks') {
    return ticksSaid(Number(value.value));
  }
  if (value.type === 'integer') {
    const name = namesOf(object).get(value.value);
    if (name) {
      return `${name} (${value.value})`;
    }
  }
  if (value.type === 'hex' && object?.is === 'moment') {
    return momentSaid(value.value) ?? value.value;
  }
  if (isNumeric(value)) {
    return `${isCounter(value) || value.type === 'gauge' ? grouped(value.value) : value.value}${object?.unit ? ` ${object.unit}` : ''}`;
  }
  return value.value;
}

const HEX = /^[\da-f]*$/i;
/** Octets as they are written here: two digits each, a colon between them. */
export function hexOf(text: string): string | undefined {
  const digits = text.replace(/0x|[\s:,.-]/gi, '');
  return HEX.test(digits) && digits.length % 2 === 0
    ? Array.from({ length: digits.length / 2 }, (_, at) => digits.slice(2 * at, 2 * at + 2).toLowerCase()).join(':')
    : undefined;
}
const isWhole = (text: string, least: number, most: number): boolean =>
  /^-?\d+$/.test(text) && Number(text) >= least && Number(text) <= most;
/** An address of the internet protocol, version 4. */
export const isAddress = (text: string): boolean =>
  text.split('.').length === 4 && text.split('.').every(part => /^\d{1,3}$/.test(part) && Number(part) < 256);

/** The text a value of a type is kept as, from what a person typed: a name of the object is its number. Throws, in words,
    where it is none of the type. */
export function valueFrom(type: SettableForm, typed: string, object?: Pick<MibObject, 'values'>): string {
  const text = typed.trim();
  switch (type) {
    case 'integer': {
      const named = [...namesOf(object)].find(([, name]) => name.toLowerCase() === text.toLowerCase())?.[0] ?? text;
      if (!isWhole(named, -0x80000000, 0x7fffffff)) {
        const names = [...namesOf(object).values()];
        throw new Error(`"${typed}" is no whole number${names.length ? `, and none of ${names.join(', ')}` : ''}.`);
      }
      return String(Number(named));
    }
    case 'gauge':
    case 'ticks':
      if (!isWhole(text, 0, 0xffffffff)) {
        throw new Error(`"${typed}" is no whole number from 0 to 4294967295.`);
      }
      return String(Number(text));
    case 'hex': {
      const hex = hexOf(text);
      if (hex === undefined) {
        throw new Error(`"${typed}" is not in hex: two digits, 0 to 9 and a to f, for each octet.`);
      }
      return hex;
    }
    case 'oid': {
      const oid = oidOf(text);
      if (!oid?.includes('.')) {
        throw new Error(`"${typed}" is no object identifier, as 1.3.6.1.2.1.1.5.`);
      }
      return oid;
    }
    case 'address':
      if (!isAddress(text)) {
        throw new Error(`"${typed}" is no IP address, as 192.0.2.10.`);
      }
      return text;
    case 'text':
      return typed;
  }
}
const inHex = (text: string): string =>
  Array.from(new TextEncoder().encode(text), byte => byte.toString(16).padStart(2, '0')).join(':');
const octets = (value: Value): string => (value.type === 'text' ? inHex(value.value) : value.value);
/** Whether two values are the same, a text and the same octets in hex included. */
export const isSame = (a: Value, b: Value): boolean =>
  (a.type === 'text' || a.type === 'hex') && (b.type === 'text' || b.type === 'hex')
    ? octets(a) === octets(b)
    : a.type === b.type && a.value === b.value;
/** The type a value is set as; undefined for one that cannot be set, as a counter. */
export function setTypeOf(type: ValueForm): SettableForm | undefined {
  switch (type) {
    case 'integer':
    case 'text':
    case 'hex':
    case 'oid':
    case 'address':
    case 'gauge':
    case 'ticks':
      return type;
    case 'counter':
    case 'counter64':
    case 'opaque':
    case 'none':
      return undefined;
  }
}

/* the states of a row a table lets a person make and take away (RowStatus of SNMPv2-TC) */
export const ROW_STATUS = 'active=1, notInService=2, notReady=3, createAndGo=4, createAndWait=5, destroy=6';
const ACTIVE = '1';
/** Whether a device is as a setting wants it. A row that was asked to be made is there from then on, and one that was asked
    to be taken away is not. */
export function fits(wanted: Value, now: Value | undefined, object?: Pick<MibObject, 'values'>): boolean {
  if (object?.values === ROW_STATUS) {
    if (wanted.value === '6') {
      return !now || now.type === 'none';
    }
    if (wanted.value === '4' || wanted.value === '5') {
      return now?.type === 'integer' && (now.value === ACTIVE || wanted.value === '5');
    }
  }
  return !!now && isSame(wanted, now);
}
/** How fast a counter rose between two readings, a second; undefined where it began again, as when a device started. */
export function rateOf(
  before: { readonly at: number; readonly value: Value },
  now: { readonly at: number; readonly value: Value },
): number | undefined {
  const seconds = (now.at - before.at) / 1000;
  if (seconds <= 0 || before.value.type !== now.value.type || !isCounter(now.value)) {
    return undefined;
  }
  const rose = BigInt(now.value.value) - BigInt(before.value.value);
  if (rose >= 0n) {
    return Number(rose) / seconds;
  }
  /* a counter of 32 bits goes on from 0 after its last number; a fall by more than half of them is that */
  const round = now.value.type === 'counter' ? rose + (1n << 32n) : -1n;
  return round >= 0n && round < 1n << 31n ? Number(round) / seconds : undefined;
}
const UNITS = ['', 'k', 'M', 'G', 'T', 'P'];
/** A number with its unit in thousands: 12.4 Mbit/s. */
export function short(number: number, unit: string): string {
  let value = number;
  let at = 0;
  while (Math.abs(value) >= 1000 && at < UNITS.length - 1) {
    value /= 1000;
    at++;
  }
  const digits = Math.abs(value) >= 100 || Number.isInteger(value) ? 0 : 1;
  return `${value.toFixed(digits)} ${UNITS[at]}${unit}`.trim();
}
