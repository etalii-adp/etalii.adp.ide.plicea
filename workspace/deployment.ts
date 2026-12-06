/* How the program is deployed, where it is not on a person's own computer (the architecture review, recommendation 3):
   the address it listens on, the names and origins it answers besides its own, the address people open it at, and
   the folders it keeps its data in. Each is read from the environment, and each defaults to what the program is on a
   person's own computer: it listens on 127.0.0.1, answers 127.0.0.1 and localhost on its port alone, and keeps its
   data in the folders the system has for a program. A proxy in front of it, as when it runs in a container of one
   person's, names the address it is reached at and the origin its pages come from. */
import { isAbsolute } from 'node:path';
import { isIP } from 'node:net';
import type { Folders } from './system';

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
}

/* the signalling relays, STUN servers and TURN server of a collaboration */
export interface Collaborating {
  relays: readonly string[];
  stun: readonly string[];
  turn?: { url: string; username: string; credential: string };
}

export const LOOPBACK = '127.0.0.1';
/* the shared view of a collaboration as it is published, which serves the guests of a program that others cannot
   reach (spec 102, R11) */
export const PUBLISHED_SHARED_VIEW = 'https://etalii.net/adp/experiment/hosting/collaborate/';
/* the variables it reads, by what they say */
export const VARIABLES = {
  address: 'ADP_BIND_ADDRESS',
  hosts: 'ADP_TRUSTED_HOSTS',
  origins: 'ADP_TRUSTED_ORIGINS',
  publicUrl: 'ADP_PUBLIC_URL',
  data: 'ADP_DATA_FOLDER',
  settings: 'ADP_SETTINGS_FOLDER',
  relays: 'ADP_COLLABORATE_RELAYS',
  stun: 'ADP_COLLABORATE_STUN',
  turn: 'ADP_COLLABORATE_TURN',
} as const;

const listOf = (text: string | undefined): string[] =>
  (text ?? '')
    .split(',')
    .map(one => one.trim())
    .filter(Boolean);

/* The deployment the environment says, or what is wrong with it in words. A public address is answered as a host and
   trusted as an origin by itself. */
export function deploymentOf(env: Record<string, string | undefined>): Deployment | { error: string } {
  const address = env[VARIABLES.address]?.trim() || LOOPBACK;
  if (!isIP(address)) return { error: `${VARIABLES.address} is "${address}", which is no IP address.` };
  const hosts = listOf(env[VARIABLES.hosts]);
  const origins = listOf(env[VARIABLES.origins]);
  for (const host of hosts)
    if (!/^[a-zA-Z0-9.-]+(:\d{1,5})?$|^\[[0-9a-fA-F:]+\](:\d{1,5})?$/.test(host))
      return { error: `${VARIABLES.hosts} names "${host}", which is no host name.` };
  for (const origin of origins) {
    const url = URL.canParse(origin) ? new URL(origin) : null;
    if (!url || !/^https?:$/.test(url.protocol) || url.origin !== origin)
      return { error: `${VARIABLES.origins} names "${origin}", which is no origin, as https://ide.example.org is.` };
  }
  let publicUrl: string | undefined;
  const given = env[VARIABLES.publicUrl]?.trim();
  if (given) {
    const url = URL.canParse(given) ? new URL(given) : null;
    if (!url || !/^https?:$/.test(url.protocol))
      return { error: `${VARIABLES.publicUrl} is "${given}", which is no address, as https://ide.example.org/ is.` };
    publicUrl = url.href.endsWith('/') ? url.href : url.href + '/';
    hosts.push(url.host);
    origins.push(url.origin);
  }
  const folders: Partial<Folders> = {};
  for (const name of ['data', 'settings'] as const) {
    const folder = env[VARIABLES[name]]?.trim();
    if (!folder) continue;
    if (!isAbsolute(folder)) return { error: `${VARIABLES[name]} is "${folder}", which is no whole path.` };
    folders[name] = folder;
  }
  const collaborate = collaboratingOf(env);
  if ('error' in collaborate) return collaborate;
  const deployment: Deployment = {
    address,
    hosts: [...new Set(hosts)],
    origins: [...new Set(origins)],
    folders,
    collaborate,
  };
  return publicUrl ? { ...deployment, publicUrl } : deployment;
}

/* What a collaboration connects through, from the environment: ADP_COLLABORATE_RELAYS the signalling relays (wss://
   addresses), ADP_COLLABORATE_STUN the STUN servers (stun: addresses), each separated by commas, and
   ADP_COLLABORATE_TURN one TURN server as its address, the name and the credential, separated by spaces. */
function collaboratingOf(env: Record<string, string | undefined>): Collaborating | { error: string } {
  const relays = listOf(env[VARIABLES.relays]);
  for (const relay of relays)
    if (!/^wss?:\/\/[^\s/]+/.test(relay) || !URL.canParse(relay))
      return { error: `${VARIABLES.relays} names "${relay}", which is no relay, as wss://relay.example.org is.` };
  const stun = listOf(env[VARIABLES.stun]);
  for (const server of stun)
    if (!/^stuns?:[^\s]+$/.test(server))
      return {
        error: `${VARIABLES.stun} names "${server}", which is no STUN server, as stun:stun.example.org:3478 is.`,
      };
  const turnText = env[VARIABLES.turn]?.trim();
  if (!turnText) return { relays, stun };
  const [url = '', username = '', credential = '', ...more] = turnText.split(/\s+/);
  if (!/^turns?:[^\s]+$/.test(url) || more.length)
    return {
      error: `${VARIABLES.turn} is "${url}…", which is no TURN server: give its address, the name and the credential, separated by spaces, as turn:turn.example.org:3478 name secret.`,
    };
  return { relays, stun, turn: { url, username, credential } };
}

/* what it is on a person's own computer */
export const ON_THIS_COMPUTER: Deployment = {
  address: LOOPBACK,
  hosts: [],
  origins: [],
  folders: {},
  collaborate: { relays: [], stun: [] },
};

/* whether it can be reached from elsewhere than this computer: then a proxy in front of it says who is signed in */
export const reachable = (deployment: Deployment): boolean =>
  deployment.address !== LOOPBACK && deployment.address !== '::1';
