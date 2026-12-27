/* What is wrong with a document of SNMP Devices, whether or not a device answers: what keeps the tool from reading it
   (the client/reads.ts), what keeps a device from being asked or changed, and a password that stands in the file. */
import {
  document as documentOf,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
} from '../../../../../core/platform/client/reading';
import {
  AUTHS,
  isThree,
  PRIVACIES,
  SET_TYPES,
  VALUE_TYPES,
  VERSIONS,
  WATCH_FORMS,
  type Device,
  type SnmpDocument,
} from '../document';
import { calledAs, mibOf } from './mib';
import { isOid } from './oid';
import { valueFrom } from './values';

type Fault = string;
type Check = (value: unknown, path: string) => Fault | undefined;
const members = (needs: Readonly<Record<string, Check>>, may: Readonly<Record<string, Check>>): Check =>
  object((held, at) =>
    first(
      ...Object.entries(needs).map(([key, check]) => needed(held[key], `${at}.${key}`, check)),
      ...Object.entries(may).map(([key, check]) => maybe(held[key], `${at}.${key}`, check)),
    ),
  );
const device = members(
  { id: text, name: text },
  {
    description: text,
    host: text,
    port: number,
    version: oneOf(...VERSIONS),
    community: text,
    writeCommunity: text,
    user: text,
    auth: oneOf(...AUTHS),
    privacy: oneOf(...PRIVACIES),
    context: text,
    writes: flag,
    timeout: number,
  },
);
const watch = members(
  { id: text, device: text, oid: text },
  { name: text, as: oneOf(...WATCH_FORMS), least: number, most: number, unit: text },
);
const setting = members({ id: text, device: text, oid: text, type: oneOf(...SET_TYPES), value: text }, { note: text });
const held = members({ oid: text, type: oneOf(...VALUE_TYPES), value: text }, {});
const recorded = members({ id: text, device: text, when: text, values: list(held) }, {});
const known = members(
  { name: text, oid: text },
  {
    id: text,
    module: text,
    is: text,
    access: oneOf('read', 'write', 'none'),
    values: text,
    index: text,
    unit: text,
    about: text,
  },
);
/** What keeps the tool from reading a document. */
export const readsSnmp: (value: unknown) => Fault | undefined = documentOf(doc =>
  first(
    needed(doc.snmp, 'snmp', number),
    needed(doc.devices, 'devices', list(device)),
    maybe(doc.watches, 'watches', list(watch)),
    maybe(doc.settings, 'settings', list(setting)),
    maybe(doc.recorded, 'recorded', list(recorded)),
    maybe(doc.objects, 'objects', list(known)),
  ),
);

export interface Finding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
}
/* the communities every agent is delivered with, which are no secret */
const OPEN = new Set(['public', 'private']);
function deviceFindings(one: Device): Finding[] {
  const found: Finding[] = [];
  const say = (severity: Finding['severity'], words: string): void => {
    found.push({ severity, message: `"${one.name || one.id}" ${words}.` });
  };
  if (!one.name.trim()) {
    say('error', 'has no name');
  }
  if (!one.host?.trim()) {
    say('warning', 'has no address yet, so it cannot be asked');
  } else if (/[\s/]/.test(one.host.trim())) {
    say('error', `has "${one.host}" as its address, which is no name or address of a device`);
  }
  if (one.port !== undefined && !(Number.isInteger(one.port) && one.port > 0 && one.port < 65_536)) {
    say('error', `has ${one.port} as its port, which is a whole number from 1 to 65535`);
  }
  if (one.timeout !== undefined && !(one.timeout >= 0.2 && one.timeout <= 60)) {
    say('error', `waits ${one.timeout} seconds for an answer, which is from 0.2 to 60`);
  }
  if (isThree(one)) {
    if (!one.user?.trim()) {
      say('warning', 'speaks SNMPv3 and has no user yet');
    }
    if (one.privacy && !one.auth) {
      say('error', 'hides what is said without an authentication, which SNMPv3 does not do');
    }
  } else {
    for (const [which, value] of [
      ['community', one.community],
      ['write community', one.writeCommunity],
    ] as const) {
      if (value && !OPEN.has(value)) {
        say(
          'warning',
          `has its ${which} in the file, where everyone who has the project reads it: clear it, and set it as a secret under Connection`,
        );
      }
    }
  }
  return found;
}
/** Everything that is wrong with a document. */
export function findingsOf(doc: SnmpDocument): Finding[] {
  const found = doc.devices.flatMap(deviceFindings);
  const error = (message: string): void => {
    found.push({ severity: 'error', message });
  };
  const lists = [doc.devices, doc.watches, doc.settings, doc.recorded, doc.objects];
  const ids = new Set<string>();
  for (const one of lists.flatMap((each): ReadonlyArray<{ readonly id?: string }> => each ?? [])) {
    if (one.id !== undefined && ids.has(one.id)) {
      error(`Two things in it have the id ${one.id}.`);
    }
    ids.add(one.id ?? '');
  }
  const names = new Map(doc.devices.map(one => [one.id, one.name]));
  const mib = mibOf(doc);
  const wanted = new Set<string>();
  for (const one of doc.watches ?? []) {
    if (!names.has(one.device)) {
      error(`It watches ${calledAs(mib, one.oid)} of a device that is not there.`);
    }
    if (!isOid(one.oid)) {
      error(`It watches "${one.oid}", which is no number of an object.`);
    }
    if (one.as === 'gauge' && one.least !== undefined && one.most !== undefined && one.least >= one.most) {
      error(
        `The gauge of ${one.name ?? calledAs(mib, one.oid)} goes from ${one.least} to ${one.most}, which is no more.`,
      );
    }
  }
  for (const one of doc.settings ?? []) {
    const called = `${calledAs(mib, one.oid)} of ${names.get(one.device) ?? 'a device that is not there'}`;
    if (!names.has(one.device)) {
      error(`It sets ${called}.`);
    }
    if (!isOid(one.oid)) {
      error(`It sets "${one.oid}", which is no number of an object.`);
      continue;
    }
    const key = `${one.device} ${one.oid}`;
    if (wanted.has(key)) {
      error(`It sets ${called} twice.`);
    }
    wanted.add(key);
    try {
      valueFrom(one.type, one.value, mib.of(one.oid));
    } catch (failed) {
      error(`The setting of ${called} cannot be made: ${failed instanceof Error ? failed.message : String(failed)}`);
    }
    if (mib.of(one.oid)?.access === 'read') {
      error(`It sets ${called}, which can be read and not changed.`);
    }
  }
  for (const one of doc.objects ?? []) {
    if (!isOid(one.oid)) {
      error(`The object ${one.name} has "${one.oid}" as its number, which is none.`);
    }
  }
  return found;
}
