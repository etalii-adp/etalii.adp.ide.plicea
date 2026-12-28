/* What the overview and the interfaces of a device show: its lines about itself, what is watched of it as a chart or a
   number, and its interfaces laid out as on its front. */
import type { Watch } from '../../document';
import { calledAs } from '../../format/mib';
import { numbersOf, ratesOf, trafficOf, type Lamp, type Point, type Port } from '../../format/ports';
import { isCounter, isNumeric, numberOf, short } from '../../format/values';
import type { SnmpPage } from '../page';

const SYSTEM = '1.3.6.1.2.1.1';
/** What a device says of itself, beside what can be changed of it. */
export const FACTS = [
  { oid: `${SYSTEM}.1.0`, label: 'What it is' },
  { oid: `${SYSTEM}.3.0`, label: 'Has run for' },
  { oid: `${SYSTEM}.2.0`, label: 'Kind of device' },
] as const;
export const NAMES = [
  { oid: `${SYSTEM}.5.0`, label: 'Name' },
  { oid: `${SYSTEM}.4.0`, label: 'Contact' },
  { oid: `${SYSTEM}.6.0`, label: 'Location' },
] as const;
export const LAMPS: ReadonlyArray<{ readonly lamp: Lamp; readonly label: string }> = [
  { lamp: 'up', label: 'Up' },
  { lamp: 'down', label: 'Down' },
  { lamp: 'off', label: 'Switched off' },
  { lamp: 'other', label: 'Other' },
];
export const lampSaid = (lamp: Lamp): string => LAMPS.find(one => one.lamp === lamp)?.label ?? '';
/** How many interfaces each lamp has, of those that are there. */
export const lampsOf = (ports: readonly Port[]): Array<{ count: number; lamp: Lamp; label: string }> =>
  LAMPS.map(one => ({ ...one, count: ports.filter(port => port.lamp === one.lamp).length })).filter(one => one.count);
const TWO_ROWS_FROM = 9;
/** The interfaces that are drawn as the front of the device: its sockets, or all where it has none; in two rows, as on
    a switch, where there are many. */
export function frontOf(ports: readonly Port[]): { readonly sockets: readonly Port[]; readonly inTwo: boolean } {
  const sockets = ports.filter(one => one.isSocket);
  const shown = sockets.length ? sockets : ports;
  return { sockets: shown, inTwo: shown.length >= TWO_ROWS_FROM };
}
export const bits = (value: number): string => short(value, 'b/s');
/** The last point of a line, in words. */
export const lastSaid = (points: readonly Point[]): string => {
  const last = points.at(-1);
  return last ? bits(last.value) : '–';
};
export const trafficIn = (p: SnmpPage, port: Port): { readonly into: Point[]; readonly out: Point[] } =>
  trafficOf(p.live.known.samples, port.index);

export interface Tile {
  readonly watch: Watch;
  readonly name: string;
  readonly said: string;
  /** the line under the value, where it is drawn over time */
  readonly points?: readonly Point[];
  readonly pointSaid: (value: number) => string;
  /** how full its bar is, from 0 to 1 */
  readonly full?: number;
  readonly ends?: readonly [string, string];
}
/** What is watched, as it is drawn: a counter as how fast it rises, whatever was asked, since how high it stands says
    nothing over time. */
export function tileOf(p: SnmpPage, watch: Watch): Tile {
  const value = p.values.get(watch.oid);
  const object = p.mib.of(watch.oid);
  const unit = watch.unit ?? object?.unit ?? '';
  const samples = p.live.known.samples.get(watch.oid);
  const name = watch.name ?? calledAs(p.mib, watch.oid);
  const as = watch.as ?? 'value';
  const now = p.saidOf(watch.oid, value) || (value ? 'empty' : 'not known yet');
  const number = numberOf(value);
  if (value && isNumeric(value) && (as === 'rate' || (as === 'line' && isCounter(value)))) {
    const points = ratesOf(samples);
    const last = points.at(-1);
    const pointSaid = (rate: number): string => `${short(rate, unit)}/s`;
    return { watch, name, said: last ? pointSaid(last.value) : now, points, pointSaid };
  }
  const pointSaid = (one: number): string => short(one, unit);
  if (as === 'line' && number !== undefined) {
    return { watch, name, said: now, points: numbersOf(samples), pointSaid };
  }
  if (as === 'gauge' && number !== undefined) {
    const least = watch.least ?? 0;
    const most = watch.most ?? Math.max(100, number);
    return {
      watch,
      name,
      said: now,
      pointSaid,
      full: Math.min(1, Math.max(0, (number - least) / (most - least || 1))),
      ends: [pointSaid(least), pointSaid(most)],
    };
  }
  return { watch, name, said: now, pointSaid };
}

export const waiting = 'A line is drawn from the second answer on.';
