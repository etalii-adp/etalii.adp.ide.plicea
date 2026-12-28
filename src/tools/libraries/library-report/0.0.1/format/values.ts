/* The values a report works with, and how they are read from a text and written in a format. A date is held without a
   time zone: what a file says is what the report shows, wherever it is looked at. */
import { perhaps } from '../../../../../core/platform/present';

// oxlint-disable-next-line plicea/no-null-alias -- null is one of the values a file writes
export type Value = string | number | boolean | Date | null;
export type ValueKind = 'text' | 'number' | 'date' | 'boolean';

const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?)?$/;
/** The date a text writes as 2026-12-26, with a time or without; undefined where it is none. */
export function readDate(text: string): Date | undefined {
  const found = DATE.exec(text.trim());
  if (!found) {
    return undefined;
  }
  const [year, month, day, hours, minutes, seconds] = found.slice(1).map(one => Number(perhaps(one) ?? 0));
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day, hours, minutes, seconds));
  return date.getUTCMonth() === (month ?? 1) - 1 ? date : undefined;
}
/* a number as files write one, with a point for its decimals */
const NUMBER = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
export const readNumber = (text: string): number | undefined =>
  NUMBER.test(text.trim()) ? Number(text.trim()) : undefined;

/** A text of the data as the type of its field reads it; null where the text says nothing or cannot be read so. */
export function valueOf(text: string | undefined, type: ValueKind): Value {
  if (text === undefined || (type !== 'text' && !text.trim())) {
    return null;
  }
  switch (type) {
    case 'number':
      return readNumber(text) ?? null;
    case 'date':
      return readDate(text) ?? null;
    case 'boolean':
      return /^(?:true|yes|1)$/i.test(text.trim());
    case 'text':
      return text;
  }
}
/** The type that all of some texts can be read as; text where none narrower fits. */
export function typeOf(texts: readonly string[]): ValueKind {
  const said = texts.filter(one => one.trim());
  if (!said.length) {
    return 'text';
  }
  if (said.every(one => readNumber(one) !== undefined)) {
    return 'number';
  }
  if (said.every(one => readDate(one))) {
    return 'date';
  }
  return said.every(one => /^(?:true|false)$/i.test(one.trim())) ? 'boolean' : 'text';
}

const two = (value: number): string => String(value).padStart(2, '0');
/** A value as a plain text, as a file holds it. */
export function textOfValue(value: Value): string {
  if (value === null) {
    return '';
  }
  if (value instanceof Date) {
    const day = `${String(value.getUTCFullYear()).padStart(4, '0')}-${two(value.getUTCMonth() + 1)}-${two(value.getUTCDate())}`;
    const [hours, minutes, seconds] = [value.getUTCHours(), value.getUTCMinutes(), value.getUTCSeconds()];
    return hours || minutes || seconds
      ? `${day} ${two(hours)}:${two(minutes)}${seconds ? `:${two(seconds)}` : ''}`
      : day;
  }
  return typeof value === 'number' ? String(Math.round(value * 1e10) / 1e10) : String(value);
}
/** A value as a number; undefined where it is none. */
export function numberOf(value: Value | undefined): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  return typeof value === 'string' ? readNumber(value) : undefined;
}
/** Which of two values comes first: numbers and dates by how large they are, all else as texts; nothing comes first. */
export function compared(a: Value, b: Value): number {
  if (a === null || b === null) {
    return a === b ? 0 : a === null ? -1 : 1;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  const [x, y] = [numberOf(a), numberOf(b)];
  return x === undefined || y === undefined ? compared(textOfValue(a), textOfValue(b)) : x - y;
}
/** What says that two values are the same one, for groups and categories. */
export const keyOf = (value: Value): string =>
  value === null ? '' : `${value instanceof Date ? 'd' : typeof value === 'number' ? 'n' : 's'}${textOfValue(value)}`;

/* ---- formats -------------------------------------------------------------------------------------------------------- */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const grouped = (digits: string): string => {
  const first = digits.length % 3;
  return [...(first ? [digits.slice(0, first)] : []), ...(digits.slice(first).match(/\d{3}/g) ?? [])].join(',');
};
/** A number with so many decimals, its thousands apart where asked. */
export function fixed(value: number, least: number, most = least, thousands = true): string {
  const text = Math.abs(value).toFixed(Math.min(most, 15));
  const [whole = '0', decimals = ''] = text.split('.');
  let kept = decimals;
  while (kept.length > least && kept.endsWith('0')) {
    kept = kept.slice(0, -1);
  }
  const zero = !/[1-9]/.test(whole + kept);
  return `${value < 0 && !zero ? '-' : ''}${thousands ? grouped(whole) : whole}${kept ? `.${kept}` : ''}`;
}
/* the standard numeric formats of .NET, as N1 and P0 */
function standard(letter: string, digits: number | undefined, value: number): string | undefined {
  switch (letter.toUpperCase()) {
    case 'N':
      return fixed(value, digits ?? 2);
    case 'F':
      return fixed(value, digits ?? 2, digits ?? 2, false);
    case 'C':
      return value < 0 ? `-$${fixed(-value, digits ?? 2)}` : `$${fixed(value, digits ?? 2)}`;
    case 'P':
      return `${fixed(value * 100, digits ?? 2)} %`;
    case 'D':
      return `${value < 0 ? '-' : ''}${String(Math.abs(Math.round(value))).padStart(digits ?? 0, '0')}`;
    case 'E':
      return value.toExponential(digits ?? 6);
    case 'G':
      return textOfValue(value);
    default:
      return undefined;
  }
}
/* a pattern of digits, as #,##0.0 "MW", which .NET and Java write alike */
function patterned(pattern: string, value: number): string {
  const parts = pattern.split(';');
  const own = value < 0 && parts[1] !== undefined;
  const part = own ? parts[1] : value === 0 && parts[2] !== undefined ? parts[2] : parts[0];
  /* the texts in quotes stand for themselves */
  const texts: string[] = [];
  const bare = (part ?? '').replace(/"([^"]*)"|'([^']*)'|\\(.)/g, (_, a?: string, b?: string, c?: string) => {
    texts.push(a ?? b ?? c ?? '');
    return String.fromCharCode(0xe000 + texts.length - 1);
  });
  const digits = /[#0][#0,]*(?:\.[#0]*)?|\.[#0]+/.exec(bare);
  const said = (text: string): string =>
    text.replace(/[\ue000-\uf8ff]/g, one => texts[one.charCodeAt(0) - 0xe000] ?? '');
  if (!digits) {
    return said(bare);
  }
  const [whole = '', decimals = ''] = digits[0].split('.');
  /* a comma that ends the digits divides by a thousand */
  const core = whole.replace(/(?<!,),+$/, '');
  const thousands = whole.slice(core.length);
  const scaled = value * (bare.includes('%') ? 100 : 1) * 1000 ** -thousands.length;
  const least = decimals.replace(/#/g, '').length;
  let text = fixed(own ? Math.abs(scaled) : scaled, least, decimals.length, core.includes(','));
  const minimum = core.replace(/[^0]/g, '').length;
  const [before = '', after] = text.split('.');
  const plain = before.replace(/\D/g, '');
  if (plain.length < minimum) {
    text = `${before.startsWith('-') ? '-' : ''}${plain.padStart(minimum, '0')}${after === undefined ? '' : `.${after}`}`;
  } else if (!minimum && plain === '0' && after) {
    text = text.replace('0.', '.');
  }
  return said(bare.slice(0, digits.index)) + text + said(bare.slice(digits.index + digits[0].length));
}
const DATE_FORMATS: Readonly<Record<string, string>> = {
  d: 'M/d/yyyy',
  D: 'dddd, MMMM d, yyyy',
  g: 'M/d/yyyy h:mm tt',
  G: 'M/d/yyyy h:mm:ss tt',
  t: 'h:mm tt',
  T: 'h:mm:ss tt',
  M: 'MMMM d',
  m: 'MMMM d',
  Y: 'MMMM yyyy',
  y: 'MMMM yyyy',
  s: "yyyy-MM-dd'T'HH:mm:ss",
};
/** A date in a pattern, as yyyy-MM-dd HH:mm or d MMM, which .NET and Java write alike but for the day of the week
    (ddd, EEE) and the half of the day (tt, a). */
export function dated(pattern: string, value: Date): string {
  const long = DATE_FORMATS[pattern] ?? pattern;
  return long.replace(/'([^']*)'|"([^"]*)"|(y+|M+|d+|E+|H+|h+|m+|s+|t+|a)/g, (all, a?: string, b?: string) => {
    if (a !== undefined || b !== undefined) {
      return a ?? b ?? '';
    }
    const [letter, count] = [all[0], all.length];
    const number = (one: number): string => (count > 1 ? two(one) : String(one));
    const day = DAYS[value.getUTCDay()] ?? '';
    switch (letter) {
      case 'y':
        return count === 2 ? two(value.getUTCFullYear() % 100) : String(value.getUTCFullYear());
      case 'M': {
        const month = MONTHS[value.getUTCMonth()] ?? '';
        return count > 3 ? month : count === 3 ? month.slice(0, 3) : number(value.getUTCMonth() + 1);
      }
      case 'E':
        return count > 3 ? day : day.slice(0, 3);
      case 'd':
        return count > 3 ? day : count === 3 ? day.slice(0, 3) : number(value.getUTCDate());
      case 'H':
        return number(value.getUTCHours());
      case 'h':
        return number(value.getUTCHours() % 12 || 12);
      case 'm':
        return number(value.getUTCMinutes());
      case 's':
        return number(value.getUTCSeconds());
      default:
        return value.getUTCHours() < 12 ? 'AM' : 'PM';
    }
  });
}
/** A value in a format of .NET (N1, P0, yyyy-MM-dd) or a pattern of Java (#,##0.0); as it is where none is said. */
export function formatted(value: Value, format = ''): string {
  if (value === null || !format.trim()) {
    return textOfValue(value);
  }
  if (value instanceof Date) {
    return dated(format, value);
  }
  if (typeof value !== 'number') {
    return textOfValue(value);
  }
  const named = /^([A-Za-z])(\d{0,2})$/.exec(format);
  const said = named && standard(named[1] ?? '', named[2] ? Number(named[2]) : undefined, value);
  return said ?? patterned(format, value);
}
