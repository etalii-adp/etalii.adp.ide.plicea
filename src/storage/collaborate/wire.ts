/* What a collaboration's pages go by when they connect, without the connection itself (channel.ts), which a page loads
   only once it joins a room: the name the rooms are under, the servers it connects through, and the Wire a session
   speaks through (spec 102, research R1, R2, R11). */

/* the one name every collaboration's rooms are under */
export const APP_ID = 'etalii.net/adp/collaborate';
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
  self(): Promise<From>;
  send(message: unknown, to?: string): void;
  onMessage(handler: (message: unknown, from: From) => void): void;
  onJoin(handler: (from: From) => void): void;
  onLeave(handler: (from: From) => void): void;
  /* a connection that could not be made, or the relays that cannot be reached, in words */
  onTrouble(handler: (trouble: 'relays' | 'direct', words: string) => void): void;
  close(): Promise<void>;
}

/* the configuration of a room, from the settings: a TURN server is used only where one is set (R2) */
export function roomConfig(room: string, connecting: Connecting) {
  return {
    appId: APP_ID,
    password: room,
    identity: 'none' as const,
    maxUsers: MOST_USERS,
    rtcConfig: { iceServers: connecting.stun.length ? [{ urls: [...connecting.stun] }] : [] },
    ...(connecting.turn ? { turnConfig: [{ ...connecting.turn }] } : {}),
  };
}
