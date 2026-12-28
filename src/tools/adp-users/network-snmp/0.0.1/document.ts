/* The document of SNMP Devices: the devices, what of them is watched, the settings they should have, the values that
   were kept of them, and the objects that were read from MIB files beside the ones the tool knows. What a device
   answers now is never in it, and neither is a password: each person sets their own, which their Plicea keeps.
   Everything has an id, so that the changes of several people are told apart while the document is shared (spec 102). */
export interface SnmpDocument {
  /** the version of the form, 1; a file written by hand may leave it out */
  snmp?: number;
  devices: Device[];
  watches?: Watch[];
  /** what the devices should be set to: changed here with undo and redo, and made so on the devices by Apply */
  settings?: Setting[];
  /** the last values a person kept of a device, shown where it cannot be asked */
  recorded?: Recorded[];
  /** the objects read from MIB files */
  objects?: MibObject[] | undefined;
}
export type Version = '1' | '2c' | '3';
export const VERSIONS: readonly Version[] = ['1', '2c', '3'];
export type Auth = 'md5' | 'sha' | 'sha224' | 'sha256' | 'sha384' | 'sha512';
export const AUTHS: readonly Auth[] = ['md5', 'sha', 'sha224', 'sha256', 'sha384', 'sha512'];
export type Privacy = 'des' | 'aes';
export const PRIVACIES: readonly Privacy[] = ['des', 'aes'];

export interface Device {
  id: string;
  name: string;
  description?: string;
  host?: string;
  /** 161 where it says nothing */
  port?: number;
  /** 2c where it says nothing */
  version?: Version;
  /** the community it is read with; public where it says nothing. One that is a secret is set by each person */
  community?: string;
  /** the community it is changed with, where it is one everybody may know */
  writeCommunity?: string;
  /** SNMPv3: the user, how it proves who it is and how what is said is hidden; the passwords are secrets */
  user?: string;
  auth?: Auth;
  privacy?: Privacy;
  context?: string;
  /** whether settings may be applied to it: a person allows it for each device */
  writes?: boolean | undefined;
  /** how long an answer is waited for, in seconds; 3 where it says nothing */
  timeout?: number;
}
/** What a value is drawn as: the value itself, a line over time, a bar between its least and its most, or how fast a
    counter rises. */
export type WatchForm = 'value' | 'line' | 'gauge' | 'rate';
export const WATCH_FORMS: readonly WatchForm[] = ['value', 'line', 'gauge', 'rate'];
export interface Watch {
  id: string;
  device: string;
  oid: string;
  name?: string | undefined;
  /** value where it says nothing */
  as?: WatchForm | undefined;
  least?: number | undefined;
  most?: number | undefined;
  unit?: string | undefined;
}
/** The forms a value of SNMP has. A text of octets that is no readable text is hex. */
export type ValueForm =
  'integer' | 'text' | 'hex' | 'oid' | 'address' | 'counter' | 'gauge' | 'ticks' | 'opaque' | 'counter64' | 'none';
export const VALUE_TYPES: readonly ValueForm[] = [
  'integer',
  'text',
  'hex',
  'oid',
  'address',
  'counter',
  'gauge',
  'ticks',
  'opaque',
  'counter64',
  'none',
];
/** The forms a value can be set to. */
export type SettableForm = 'integer' | 'text' | 'hex' | 'oid' | 'address' | 'gauge' | 'ticks';
export const SET_TYPES: readonly SettableForm[] = ['integer', 'text', 'hex', 'oid', 'address', 'gauge', 'ticks'];
/** What one object of a device should be. */
export interface Setting {
  id: string;
  device: string;
  oid: string;
  type: SettableForm;
  value: string;
  /** why, in a few words */
  note?: string;
}
/** A value a device answered, as a text whatever its type. */
export interface Held {
  oid: string;
  type: ValueForm;
  value: string;
}
/** What a device answered at some time. */
export interface Recorded {
  id: string;
  device: string;
  /** when, as an ISO time */
  when: string;
  values: Held[];
}
export type Access = 'read' | 'write' | 'none';
/** An object of a MIB: what its number is called and what its value is. */
export interface MibObject {
  id?: string;
  name: string;
  oid: string;
  /** the module it was read from */
  module?: string;
  /** what its values are: a type of SNMP, table, row, or a convention, as mac */
  is?: string;
  access?: Access;
  /** the names of its values: up=1, down=2 */
  values?: string;
  /** what the rows of its table are known by, after commas */
  index?: string;
  unit?: string;
  about?: string;
}

export const emptyDocument = (): SnmpDocument => ({ snmp: 1, devices: [] });
/** Whether a value is a document of SNMP Devices. */
export const isSnmpDocument = (value: unknown): value is SnmpDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as SnmpDocument).devices);
/** Whether SNMPv3 is what a device speaks. */
export const isThree = (device: Pick<Device, 'version'>): boolean => device.version === '3';
export const addressOf = (device: Device): string => `${device.host ?? ''}:${device.port ?? 161}`;
