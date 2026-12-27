/* What a collaboration's pages go by when they connect, without the connection itself (channel.ts), which a page loads
   only once it joins a room: the name the rooms are under, the servers it connects through, and the Wire a session
   speaks through (spec 102, research R1, R2, R11). */
import { nth } from '../../platform/present';

/* the one name every collaboration's rooms are under */
export const APP_ID = 'plicea.net/collaborate';
/* the host and ten guests (FR-035), and one more for a guest that comes back while its old connection is still there */
const MOST_USERS = 12;

export const DEFAULT_STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] as const;

/* how the pages find each other and connect (data-model.md, Settings of collaboration) */
export interface Connecting {
  /* public Nostr relays, by their addresses; none: Trystero's own list */
  relays?: readonly string[];
  /* a signalling relay of one's own (Trystero's ws-relay), which takes the place of the Nostr relays */
  ownRelays?: readonly string[];
  stun: readonly string[];
  turn?: { urls: string; username?: string; credential?: string };
}
export const DEFAULT_CONNECTING: Connecting = { stun: [...DEFAULT_STUN] };

/* who a message came from: the page (peer) and the person's key (user), which is the host's in the link */
export interface From {
  peer: string;
  user: string;
}
/* what a session sends and hears; to is a peer, or everyone */
export interface Wire {
  self: () => Promise<From>;
  send: (message: unknown, to?: string) => void;
  onMessage: (handler: (message: unknown, from: From) => void) => void;
  onJoin: (handler: (from: From) => void) => void;
  onLeave: (handler: (from: From) => void) => void;
  /* a connection that could not be made, or the relays that cannot be reached, in words */
  onTrouble: (handler: (trouble: 'relays' | 'direct', words: string) => void) => void;
  close: () => Promise<void>;
}

/* the configuration of a room, from the settings: a TURN server is used only where one is set (R2) */
export function roomConfig(
  room: string,
  connecting: Connecting,
): {
  turnConfig?: Array<{ urls: string; username?: string; credential?: string }>;
  appId: string;
  password: string;
  identity: 'none';
  maxUsers: number;
  rtcConfig: { iceServers: Array<{ urls: string[] }> };
} {
  return {
    appId: APP_ID,
    password: room,
    identity: 'none' as const,
    maxUsers: MOST_USERS,
    rtcConfig: { iceServers: connecting.stun.length ? [{ urls: [...connecting.stun] }] : [] },
    ...(connecting.turn ? { turnConfig: [{ ...connecting.turn }] } : {}),
  };
}

/* A relay of one's own that an address names, as a test or a program on one network names one: the pages then meet
   there and not on the public relays, with no STUN server, as on one network (research R11). The signalling relays a
   host uses otherwise travel in its links, so that its guests meet it there. */
export const RELAY_PARAMETER = 'collaborate-relay';
export const RELAYS_PARAMETER = 'collaborate-relays';
const RELAY = /^wss?:\/\/[^\s,]+$/;
/* How to connect for a collaboration, from the address of the page: the relays and the STUN servers to use; nothing
   where it asks for none. */
export function connectingOf(search: string): Connecting | undefined {
  const asked = new URLSearchParams(search);
  const relay = asked.get(RELAY_PARAMETER);
  if (relay && RELAY.test(relay)) {
    return { ownRelays: [relay], stun: [] };
  }
  const relays = (asked.get(RELAYS_PARAMETER) ?? '').split(',').filter(one => RELAY.test(one));
  return relays.length ? { relays, stun: [...DEFAULT_CONNECTING.stun] } : undefined;
}

/* how a collaboration connects, as a person or a deployment says it: each list empty and no TURN server leave the
   default in place (R11) */
export interface Collaborating {
  relays?: readonly string[];
  stun?: readonly string[];
  turn?: { url: string; username?: string; credential?: string };
}
/* What a host connects with: a relay of its own that its address names, else what the person set, else what the
   deployment set, else the defaults (R1, R2, R11). */
export function connectingFor(search: string, person?: Collaborating, deployed?: Collaborating): Connecting {
  const own = connectingOf(search);
  if (own?.ownRelays) {
    return own;
  }
  const first = <T>(of: (one: Collaborating) => readonly T[] | undefined): readonly T[] | undefined =>
    [person, deployed].map(one => (one ? of(one) : undefined)).find(list => list?.length);
  const relays = first(one => one.relays) ?? own?.relays;
  const turn = person?.turn?.url ? person.turn : deployed?.turn?.url ? deployed.turn : undefined;
  return {
    ...(relays ? { relays: [...relays] } : {}),
    stun: [...(first(one => one.stun) ?? DEFAULT_CONNECTING.stun)],
    ...(turn
      ? {
          turn: {
            urls: turn.url,
            ...(turn.username ? { username: turn.username } : {}),
            ...(turn.credential ? { credential: turn.credential } : {}),
          },
        }
      : {}),
  };
}
/* The address of the shared view a host's links open: with the relay of its own, or the signalling relays, that it
   connects with, which its guests need to meet it. Its STUN and TURN servers stay its own: a guest uses its own. */
export function sharedViewFor(view: string, connecting: Connecting): string {
  const url = new URL(view);
  url.search = '';
  if (connecting.ownRelays?.length) {
    url.searchParams.set(RELAY_PARAMETER, nth(connecting.ownRelays, 0));
  } else if (connecting.relays?.length) {
    url.searchParams.set(RELAYS_PARAMETER, connecting.relays.join(','));
  }
  return url.href;
}
