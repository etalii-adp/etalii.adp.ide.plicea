/* What the service of SNMP devices keeps for a person, in the data of their Plicea and never in the project: the
   communities and passwords of the devices, and the changes that were made on them. */
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import type { Change } from '../../format/changes';
import { ignored } from '../../../../../../core/log';

/** The secrets of a device a person can set. */
export const SECRETS = ['community', 'writeCommunity', 'authPassword', 'privacyPassword'] as const;
export type Secret = (typeof SECRETS)[number];
/** A secret with the address it was set for. The address of a device stands in the document, which others change too: a
    secret goes to no other address than the one its person knew when they set it. */
export interface KeptSecret {
  readonly value: string;
  readonly address: string;
}
export type Secrets = Readonly<Record<string, KeptSecret>>;
export const secretKey = (device: string, secret: Secret): string => `${device}.${secret}`;
const MOST_CHANGES = 500;

async function readKept<T>(
  host: ToolServiceHost,
  name: string,
  empty: T,
  is: (value: unknown) => value is T,
): Promise<T> {
  try {
    const read: unknown = JSON.parse((await host.kept(name)) ?? 'null');
    return is(read) ? read : empty;
  } catch {
    return empty;
  }
}
const isSecrets = (value: unknown): value is Secrets =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(one => typeof (one as KeptSecret | null)?.address === 'string');
const isChanges = (value: unknown): value is Change[] => Array.isArray(value);
const secretsFile = (host: ToolServiceHost): string => `${host.item}.json`;
const changesFile = (host: ToolServiceHost): string => `${host.item}.changes.json`;

export const secretsOf = (host: ToolServiceHost): Promise<Secrets> => readKept(host, secretsFile(host), {}, isSecrets);
/** Sets a secret, or forgets it where the value is empty; answers which are set. */
export async function setSecret(host: ToolServiceHost, key: string, secret: KeptSecret): Promise<string[]> {
  const { [key]: _, ...others } = await secretsOf(host);
  const now = secret.value ? { ...others, [key]: secret } : others;
  if (Object.keys(now).length) {
    await host.keep(secretsFile(host), JSON.stringify(now));
  } else {
    await host.forget(secretsFile(host));
  }
  return Object.keys(now);
}
export const changesOf = (host: ToolServiceHost): Promise<Change[]> =>
  readKept<Change[]>(host, changesFile(host), [], isChanges);
export const keepChanges = (host: ToolServiceHost, changes: readonly Change[]): Promise<void> =>
  host.keep(changesFile(host), JSON.stringify(changes.slice(-MOST_CHANGES)));

/* what is done to the devices of one document is done one after the other, so that two changes at once neither read a
   value the other is changing nor lose the other's line in what is kept */
const turns = new Map<string, Promise<unknown>>();
/** Does something after what was asked before it of the same document. */
export async function inTurn<T>(host: ToolServiceHost, run: () => Promise<T>): Promise<T> {
  const key = `${host.account}|${host.item}`;
  const mine = (turns.get(key) ?? Promise.resolve()).then(run, run);
  const settled = mine.catch(ignored('network-snmp/kept'));
  turns.set(key, settled);
  try {
    return await mine;
  } finally {
    if (turns.get(key) === settled) {
      turns.delete(key);
    }
  }
}
