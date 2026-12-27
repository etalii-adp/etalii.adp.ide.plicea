/* The changes of the document of SNMP Devices, as a person makes them on the page and the agent through its functions:
   one way for both. Each changes the document it is given, or throws, in words, why it cannot. */
import { newShortGuid } from '../../../../../core/platform/ids';
import {
  AUTHS,
  PRIVACIES,
  VERSIONS,
  type Device,
  type Held,
  type MibObject,
  type Recorded,
  type Setting,
  type SettableForm,
  type SnmpDocument,
  type ValueForm,
  type Watch,
} from '../document';
import { calledAs, mibOf, numbered, typeFor } from './mib';
import { readMib, type MibRead } from './mib-read';
import { catalogue } from './catalogue';
import { isCounter, valueFrom } from './values';
import { fieldsOf } from '../../../../../core/platform/fields';
import { leading } from '../../../../../core/platform/present';

/** What of a device can be set, apart from its id. */
export type DeviceChange = { readonly [K in keyof Omit<Device, 'id'>]?: Device[K] | '' | undefined };
/* what holds where the document says nothing, which is left out of it */
const USUAL: Partial<Device> = { port: 161, version: '2c', community: 'public', timeout: 3, writes: false };
/** Sets what is given of a device; what is empty, or holds anyway, is left out of the file. */
export function setDevice(device: Device, change: DeviceChange): void {
  const { name, port, version, auth, privacy, timeout } = change;
  if (name !== undefined && !name.trim()) {
    throw new Error('A device has a name.');
  }
  if (typeof port === 'number' && !(Number.isInteger(port) && port > 0 && port < 65_536)) {
    throw new Error('A port is a whole number from 1 to 65535.');
  }
  if (typeof timeout === 'number' && !(timeout >= 0.2 && timeout <= 60)) {
    throw new Error('An answer is waited for from 0.2 to 60 seconds.');
  }
  if (version && !VERSIONS.includes(version)) {
    throw new Error(`The version is one of ${VERSIONS.join(', ')}.`);
  }
  if (auth && !AUTHS.includes(auth)) {
    throw new Error(`The authentication is one of ${AUTHS.join(', ')}.`);
  }
  if (privacy && !PRIVACIES.includes(privacy)) {
    throw new Error(`The privacy is one of ${PRIVACIES.join(', ')}.`);
  }
  const all = fieldsOf(device);
  for (const [key, value] of Object.entries<unknown>(change)) {
    if (value === undefined) {
      continue;
    }
    const plain = typeof value === 'string' ? value.trim() : value;
    if (plain === '' || plain === USUAL[key as keyof Device]) {
      Reflect.deleteProperty(all, key);
    } else {
      all[key] = plain;
    }
  }
}
/** Adds a device at the end of the list. */
export function addDevice(doc: SnmpDocument, name: string, change: DeviceChange = {}): Device {
  const device: Device = { id: newShortGuid(), name };
  setDevice(device, { ...change, name });
  doc.devices.push(device);
  return device;
}
type Lists = 'watches' | 'settings' | 'recorded' | 'objects';
/* a list that is empty is left out of the file */
function keepList<K extends Lists>(doc: SnmpDocument, key: K, list: NonNullable<SnmpDocument[K]>): void {
  if (list.length) {
    doc[key] = list;
  } else {
    Reflect.deleteProperty(doc, key);
  }
}
/** Takes a device away, with what is watched, wanted and kept of it. */
export function removeDevice(doc: SnmpDocument, id: string): void {
  doc.devices = doc.devices.filter(one => one.id !== id);
  keepList(
    doc,
    'watches',
    (doc.watches ?? []).filter(one => one.device !== id),
  );
  keepList(
    doc,
    'settings',
    (doc.settings ?? []).filter(one => one.device !== id),
  );
  keepList(
    doc,
    'recorded',
    (doc.recorded ?? []).filter(one => one.device !== id),
  );
}
/** Moves a device to a place in the list. */
export function moveDevice(doc: SnmpDocument, id: string, to: number): void {
  const at = doc.devices.findIndex(one => one.id === id);
  if (at >= 0) {
    const [device] = leading(doc.devices.splice(at, 1), 1);
    doc.devices.splice(Math.max(0, Math.min(to, doc.devices.length)), 0, device);
  }
}

/** Sets what an object of a device should be, in the place of what it should be before. */
export function setSetting(
  doc: SnmpDocument,
  device: string,
  object: string,
  typed: string,
  more: {
    readonly type?: SettableForm | undefined;
    readonly now?: ValueForm | undefined;
    readonly note?: string | undefined;
  } = {},
): Setting {
  const mib = mibOf(doc);
  const oid = numbered(mib, object);
  const known = mib.of(oid);
  if (known?.access === 'read' || known?.is === 'counter' || known?.is === 'counter64') {
    throw new Error(`${calledAs(mib, oid)} can be read and not changed.`);
  }
  const type = more.type ?? typeFor(known, more.now, typed);
  const value = valueFrom(type, typed, known);
  const list = doc.settings ?? [];
  const found = list.find(one => one.device === device && one.oid === oid);
  const setting: Setting = found ?? { id: newShortGuid(), device, oid, type, value };
  setting.type = type;
  setting.value = value;
  if (more.note !== undefined) {
    if (more.note.trim()) {
      setting.note = more.note.trim();
    } else {
      delete setting.note;
    }
  }
  if (!found) {
    list.push(setting);
  }
  doc.settings = list;
  return setting;
}
/** Takes a setting out of the document; the device keeps its value until Apply. */
export function removeSetting(doc: SnmpDocument, id: string): void {
  keepList(
    doc,
    'settings',
    (doc.settings ?? []).filter(one => one.id !== id),
  );
}

/** Watches an object of a device; a counter is watched as how fast it rises where nothing else is said. */
export function addWatch(
  doc: SnmpDocument,
  device: string,
  object: string,
  more: Omit<Partial<Watch>, 'id' | 'device' | 'oid'> & { readonly now?: ValueForm } = {},
): Watch {
  const mib = mibOf(doc);
  const oid = numbered(mib, object);
  const known = mib.of(oid);
  const isRising =
    known?.is === 'counter' || known?.is === 'counter64' || (!!more.now && isCounter({ type: more.now }));
  const as = more.as ?? (isRising ? 'rate' : undefined);
  const { now: _, ...said } = more;
  const watch: Watch = { id: newShortGuid(), device, oid };
  setWatch(watch, { ...said, as });
  doc.watches = [...(doc.watches ?? []), watch];
  return watch;
}
/** What a watch is given; a member that is empty is taken out of it. */
export type WatchChange = { readonly [K in keyof Omit<Watch, 'id' | 'device' | 'oid'>]?: Watch[K] | '' };
/** Sets what is given of something that is watched; what is empty is left out of the file. */
export function setWatch(watch: Watch, change: WatchChange): void {
  const all = fieldsOf(watch);
  for (const [key, value] of Object.entries<string | number | undefined>(change)) {
    if (value === undefined) {
      continue;
    }
    if (value === '' || (key === 'as' && value === 'value')) {
      Reflect.deleteProperty(all, key);
    } else {
      all[key] = value;
    }
  }
}
/** Watches something no longer. */
export function removeWatch(doc: SnmpDocument, id: string): void {
  keepList(
    doc,
    'watches',
    (doc.watches ?? []).filter(one => one.id !== id),
  );
}

/** The most values that are kept of a device. */
export const MOST_RECORDED = 1500;
/** Keeps what a device answered, in the place of what was kept of it before. */
export function record(doc: SnmpDocument, device: string, when: string, values: readonly Held[]): Recorded {
  const list = doc.recorded ?? [];
  const kept = values.filter(one => one.type !== 'none').slice(0, MOST_RECORDED);
  const at = list.findIndex(one => one.device === device);
  const recorded: Recorded = {
    id: list[at]?.id ?? newShortGuid(),
    device,
    when,
    values: kept.map(({ oid, type, value }) => ({ oid, type, value })),
  };
  if (at < 0) {
    list.push(recorded);
  } else {
    list[at] = recorded;
  }
  doc.recorded = list;
  return recorded;
}

/** Takes the objects of a MIB file into the document, in the place of those of the same module; what the tool knows by
    itself is left out. */
export function importMib(doc: SnmpDocument, text: string): MibRead & { readonly taken: number } {
  const read = readMib(text, mibOf(doc));
  const known = new Map(catalogue().map(one => [one.oid, one.name]));
  const fresh = read.objects.filter(one => known.get(one.oid) !== one.name);
  const taken = fresh.map((one): MibObject => ({ id: newShortGuid(), ...one }));
  keepList(doc, 'objects', [...(doc.objects ?? []).filter(one => one.module !== read.module), ...taken]);
  return { ...read, taken: taken.length };
}
/** Forgets the objects of a MIB file. */
export function removeModule(doc: SnmpDocument, module: string): void {
  keepList(
    doc,
    'objects',
    (doc.objects ?? []).filter(one => one.module !== module),
  );
}
/** The modules whose objects a document holds. */
export const modulesOf = (doc: SnmpDocument): string[] => [
  ...new Set((doc.objects ?? []).flatMap(one => (one.module ? [one.module] : []))),
];
