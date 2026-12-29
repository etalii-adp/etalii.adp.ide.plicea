/* How a device of the document is reached: with what this person set for it, over a session of its own (protocol/). */
import { namedIn } from '../../../../../../core/platform/service/agent-kit';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { form } from '../../disk/disk';
import { addressOf, isSnmpDocument, isThree, type Device, type SnmpDocument } from '../../document';
import { tool } from '../../tool';
import { Session, type Speaking } from '../protocol/session';
import { secretKey, secretsOf, type Secret, type Secrets } from './kept';
import { nth } from '../../../../../../core/platform/present';

/** The document as it is saved now. */
export async function documentOf(host: ToolServiceHost): Promise<SnmpDocument> {
  const read = host.document ? form.text.read(await host.document()) : undefined;
  if (!isSnmpDocument(read)) {
    throw new Error('SNMP devices cannot read its document: it has no list of devices.');
  }
  return read;
}
/** The device that is named by its id or its name; the only one where none is named. */
export function deviceIn(doc: SnmpDocument, named: string | undefined): Device {
  if (!named && doc.devices.length === 1) {
    return nth(doc.devices, 0);
  }
  return nth(
    doc.devices,
    namedIn(
      doc.devices,
      named ?? '',
      'device',
      one => one.id,
      one => one.name,
    ),
  );
}
const USUAL_TIMEOUT = 3;
/** What a device is spoken to with, to read it or to change it. */
export function speakingOf(device: Device, secrets: Secrets, toChange: boolean): Speaking {
  if (!device.host?.trim()) {
    throw new Error(`"${device.name}" has no address yet. Give it one under Connection.`);
  }
  const secret = (name: Secret): string | undefined => {
    const key = secretKey(device.id, name);
    const kept = Object.hasOwn(secrets, key) ? secrets[key] : undefined;
    if (kept && kept.address !== addressOf(device)) {
      throw new Error(
        `The address of "${device.name}" is ${addressOf(device)} now, and its passwords were set for ${kept.address}. Set them again under Connection if it is the right one.`,
      );
    }
    return kept?.value;
  };
  const read = secret('community') ?? device.community ?? 'public';
  const forChanges = toChange ? (secret('writeCommunity') ?? device.writeCommunity ?? read) : read;
  const host = device.host.trim();
  return {
    /* an IPv6 address stands between brackets, as in every address with a port */
    address: addressOf({ ...device, host: host.includes(':') && !host.startsWith('[') ? `[${host}]` : host }),
    version: device.version ?? '2c',
    community: forChanges,
    ...(forChanges === read ? {} : { calledCommunity: 'community for changes' }),
    ...(isThree(device)
      ? {
          user: device.user,
          auth: device.auth,
          authPassword: secret('authPassword'),
          privacy: device.auth ? device.privacy : undefined,
          privacyPassword: secret('privacyPassword'),
          context: device.context,
        }
      : {}),
    timeoutMs: (device.timeout ?? USUAL_TIMEOUT) * 1000,
    tries: 2,
  };
}
const ONLINE =
  'The online version of Plicea runs in a browser, which cannot send the datagrams SNMP is made of. It shows the values that were kept of a device; open the project in Plicea on your computer to ask the device itself.';
/** Runs something in a session with a device, which is closed afterwards. */
export async function spoken<T>(
  host: ToolServiceHost,
  device: Device,
  run: (session: Session) => Promise<T>,
  toChange = false,
): Promise<T> {
  if (host.offered.online) {
    throw new Error(ONLINE);
  }
  const by = speakingOf(device, await secretsOf(host), toChange);
  const session = new Session((asked, told) => host.io(tool).open(asked, told), by);
  try {
    return await run(session);
  } finally {
    session.close();
  }
}
