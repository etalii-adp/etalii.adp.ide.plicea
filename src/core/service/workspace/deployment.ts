/* How the program is deployed, where it is not on a person's own computer (the architecture review, recommendation 3):
   the address it listens on, the names and origins it answers besides its own, the address people open it at, and
   the folders it keeps its data in. Each is read from the environment, and each defaults to what the program is on a
   person's own computer: it listens on 127.0.0.1, answers 127.0.0.1 and localhost on its port alone, and keeps its
   data in the folders the system has for a program. A proxy in front of it, as when it runs in a container of one
   person's, names the address it is reached at and the origin its pages come from. */
import { createHmac } from 'node:crypto';
import { isAbsolute, resolve } from 'node:path';
import { isIP } from 'node:net';
import type { Folders } from './system';
import { nonEmpty } from '../../platform/present';

export interface Deployment {
  /* the address it listens on */
  address: string;
  /* what a request may name as its host besides 127.0.0.1 and localhost on its port, each as host or host:port */
  hosts: readonly string[];
  /* where a page that opens its WebSocket may come from besides the address the request is for, as scheme://host */
  origins: readonly string[];
  /* the address people open, ending in /, where it is not the one it listens on */
  publicUrl?: string;
  /* the folders of its data and its settings, where they are not the system's */
  folders: Partial<Folders>;
  /* how a collaboration on a drawing connects where a person set nothing (spec 102, R11): each list empty and no
     TURN server where the variables say nothing, and then the page's own defaults hold */
  collaborate: Collaborating;
  /* whether its tools may run the commands they declare (ide-io, etalii.adp spec 116): on a person's own computer
     unless PLICEA_TOOL_PROCESSES says off, and where others reach it only where it says on */
  toolProcesses: boolean;
}

/* the signaling relays, STUN servers and TURN server of a collaboration: the TURN server with a name and credential
   that hold until they are changed, or with the secret it shares with the program, from which a credential that
   holds for TURN_HOURS is made for each person who signs in (the second architecture review, recommendation 3) */
export interface Collaborating {
  relays: readonly string[];
  stun: readonly string[];
  turn?: { url: string; username: string; credential: string; secret?: string };
}

/* how long a TURN credential made from the shared secret holds */
export const TURN_HOURS = 12;
/* The TURN server a person is told of: as the deployment names it, or with a name and credential of the person's own
   that end after TURN_HOURS, in the form TURN servers check against the secret they share (a name that is the moment
   it ends, in seconds, and who it is for; a credential that is the HMAC-SHA1 of the name, in base64), as coturn's
   use-auth-secret does. */
export function turnFor(
  turn: Collaborating['turn'],
  who: string,
  now = Date.now(),
): { url: string; username: string; credential: string } | undefined {
  if (!turn) {
    return undefined;
  }
  if (!turn.secret) {
    return { url: turn.url, username: turn.username, credential: turn.credential };
  }
  const username = `${Math.floor(now / 1000) + TURN_HOURS * 3600}:${who}`;
  return { url: turn.url, username, credential: createHmac('sha1', turn.secret).update(username).digest('base64') };
}

export const LOOPBACK = '127.0.0.1';
/* the shared view of a collaboration as it is published, which serves the guests of a program that others cannot
   reach (spec 102, R11) */
export const PUBLISHED_SHARED_VIEW = 'https://plicea.net/collaborate/';
/* the variables it reads, by what they say */
export const VARIABLES = {
  address: 'PLICEA_BIND_ADDRESS',
  hosts: 'PLICEA_TRUSTED_HOSTS',
  origins: 'PLICEA_TRUSTED_ORIGINS',
  publicUrl: 'PLICEA_PUBLIC_URL',
  data: 'PLICEA_DATA_FOLDER',
  settings: 'PLICEA_SETTINGS_FOLDER',
  relays: 'PLICEA_COLLABORATE_RELAYS',
  stun: 'PLICEA_COLLABORATE_STUN',
  turn: 'PLICEA_COLLABORATE_TURN',
  turnSecret: 'PLICEA_COLLABORATE_TURN_SECRET',
  processes: 'PLICEA_TOOL_PROCESSES',
} as const;
/* The name a variable had before it was Plicea's (docs/naming.md): PLICEA_DATA_FOLDER was ADP_DATA_FOLDER. */
export const formerNameOf = (name: string): string => name.replace(/^PLICEA_/, 'ADP_');
/** An environment in which a variable that is set by its former name alone is set by its name too, so that what a
    deployment set before the names changed still holds. The name of now wins where both are set. */
export function withFormerNames(
  env: Record<string, string | undefined>,
  names: readonly string[] = Object.values(VARIABLES),
): Record<string, string | undefined> {
  const read = { ...env };
  for (const name of names) {
    read[name] ??= env[formerNameOf(name)];
  }
  return read;
}

const listOf = (text: string | undefined): string[] =>
  (text ?? '')
    .split(',')
    .map(one => one.trim())
    .filter(Boolean);

/* The deployment the environment says, or what is wrong with it in words. A public address is answered as a host and
   trusted as an origin by itself. */
export function deploymentOf(set: Record<string, string | undefined>): Deployment | { error: string } {
  const env = withFormerNames(set);
  const address = nonEmpty(env[VARIABLES.address]?.trim()) ?? LOOPBACK;
  if (!isIP(address)) {
    return { error: `${VARIABLES.address} is "${address}", which is no IP address.` };
  }
  const hosts = listOf(env[VARIABLES.hosts]);
  const origins = listOf(env[VARIABLES.origins]);
  for (const host of hosts) {
    if (!/^[a-zA-Z0-9.-]+(:\d{1,5})?$|^\[[0-9a-fA-F:]+\](:\d{1,5})?$/.test(host)) {
      return { error: `${VARIABLES.hosts} names "${host}", which is no host name.` };
    }
  }
  for (const origin of origins) {
    const url = URL.canParse(origin) ? new URL(origin) : null;
    if (!url || !/^https?:$/.test(url.protocol) || url.origin !== origin) {
      return { error: `${VARIABLES.origins} names "${origin}", which is no origin, as https://ide.example.org is.` };
    }
  }
  let publicUrl: string | undefined;
  const given = env[VARIABLES.publicUrl]?.trim();
  if (given) {
    const url = URL.canParse(given) ? new URL(given) : null;
    if (!url || !/^https?:$/.test(url.protocol)) {
      return { error: `${VARIABLES.publicUrl} is "${given}", which is no address, as https://ide.example.org/ is.` };
    }
    publicUrl = url.href.endsWith('/') ? url.href : url.href + '/';
    hosts.push(url.host);
    origins.push(url.origin);
  }
  const folders: Partial<Folders> = {};
  for (const name of ['data', 'settings'] as const) {
    const folder = env[VARIABLES[name]]?.trim();
    if (!folder) {
      continue;
    }
    if (!isAbsolute(folder)) {
      return { error: `${VARIABLES[name]} is "${folder}", which is no whole path.` };
    }
    folders[name] = resolve(folder);
  }
  const collaborate = collaboratingOf(env);
  if ('error' in collaborate) {
    return collaborate;
  }
  const processes = env[VARIABLES.processes]?.trim().toLowerCase();
  if (processes && processes !== 'on' && processes !== 'off') {
    return { error: `${VARIABLES.processes} is "${processes}", which is neither on nor off.` };
  }
  const deployment: Deployment = {
    address,
    hosts: [...new Set(hosts)],
    origins: [...new Set(origins)],
    folders,
    collaborate,
    toolProcesses: processes ? processes === 'on' : address === LOOPBACK || address === '::1',
  };
  return publicUrl ? { ...deployment, publicUrl } : deployment;
}

/* What a collaboration connects through, from the environment: PLICEA_COLLABORATE_RELAYS the signaling relays (wss://
   addresses), PLICEA_COLLABORATE_STUN the STUN servers (stun: addresses), each separated by commas, and
   PLICEA_COLLABORATE_TURN one TURN server as its address, the name and the credential, separated by spaces. */
function collaboratingOf(env: Record<string, string | undefined>): Collaborating | { error: string } {
  const relays = listOf(env[VARIABLES.relays]);
  for (const relay of relays) {
    if (!/^wss?:\/\/[^\s/]+/.test(relay) || !URL.canParse(relay)) {
      return { error: `${VARIABLES.relays} names "${relay}", which is no relay, as wss://relay.example.org is.` };
    }
  }
  const stun = listOf(env[VARIABLES.stun]);
  for (const server of stun) {
    if (!/^stuns?:[^\s]+$/.test(server)) {
      return {
        error: `${VARIABLES.stun} names "${server}", which is no STUN server, as stun:stun.example.org:3478 is.`,
      };
    }
  }
  const turnText = env[VARIABLES.turn]?.trim();
  const secret = env[VARIABLES.turnSecret]?.trim();
  if (!turnText) {
    if (secret) {
      return { error: `${VARIABLES.turnSecret} is set, and ${VARIABLES.turn} names no TURN server for it.` };
    }
    return { relays, stun };
  }
  /* with a shared secret, the TURN server is named by its address alone: each person gets a credential of their own */
  if (secret) {
    if (!/^turns?:[^\s]+$/.test(turnText)) {
      return {
        error: `${VARIABLES.turn} is "${turnText}", which is no TURN server: with ${VARIABLES.turnSecret}, give its address alone, as turn:turn.example.org:3478 is.`,
      };
    }
    return { relays, stun, turn: { url: turnText, username: '', credential: '', secret } };
  }
  const [url = '', username = '', credential = '', ...more] = turnText.split(/\s+/);
  if (!/^turns?:[^\s]+$/.test(url) || more.length) {
    return {
      error: `${VARIABLES.turn} is "${url}…", which is no TURN server: give its address, the name and the credential, separated by spaces, as turn:turn.example.org:3478 name secret.`,
    };
  }
  return { relays, stun, turn: { url, username, credential } };
}

/* what it is on a person's own computer */
export const ON_THIS_COMPUTER: Deployment = {
  address: LOOPBACK,
  hosts: [],
  origins: [],
  folders: {},
  collaborate: { relays: [], stun: [] },
  toolProcesses: true,
};

/* whether it can be reached from elsewhere than this computer: then a proxy in front of it says who is signed in */
export const reachable = (deployment: Deployment): boolean =>
  deployment.address !== LOOPBACK && deployment.address !== '::1';
