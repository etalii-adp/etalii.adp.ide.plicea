/* How the pages of a collaboration reach each other (spec 102, research R1, R2, R11): Trystero joins a room by its
   name, finding the other pages through public signalling relays over WebSockets (Nostr, by default) or through a
   relay of one's own, and connects them over WebRTC, through the STUN servers and a TURN server of the settings. The
   room's name is its password too, so what the relays see of the handshakes is unreadable. Nothing here knows the
   messages: a session (host.ts, guest.ts) speaks through a Wire, which tests give it in memory. */
import { joinRoom as joinNostr } from 'trystero';
import { joinRoom as joinRelay } from '@trystero-p2p/ws-relay';
import type { Room } from 'trystero';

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

const RELAYS_WORDS =
  'The services that connect the pages cannot be reached. Check the connection to the internet; it is tried again.';
const DIRECT_WORDS =
  'The networks of the two computers allow no direct connection. A TURN server can be set under Settings, Collaboration.';

/* A room of Trystero as a Wire: one action carries every message. */
export function wireOf(room: string, connecting: Connecting): Wire {
  const config = roomConfig(room, connecting);
  const joined: Room = connecting.ownRelays?.length
    ? joinRelay({ ...config, relayConfig: { urls: [...connecting.ownRelays] } }, room)
    : joinNostr(
        { ...config, ...(connecting.relays?.length ? { relayConfig: { urls: [...connecting.relays] } } : {}) },
        room,
      );
  const action = joined.makeAction<string>('m');
  return {
    self: async () => {
      const self = await joined.getSelf();
      return { peer: self.peerId, user: self.userId };
    },
    send: (message, to) => void action.send(JSON.stringify(message), to ? { target: to } : {}).catch(() => {}),
    onMessage: handler =>
      void action.onMessage((data, context) => {
        let message: unknown;
        try {
          message = JSON.parse(data);
        } catch {
          return;
        }
        handler(message, { peer: context.peerId, user: context.userId });
      }),
    onJoin: handler =>
      void joined.onPeerJoin(context => handler({ peer: context.peerId, user: context.userId }), { replay: true }),
    onLeave: handler => void joined.onPeerLeave(context => handler({ peer: context.peerId, user: context.userId })),
    onTrouble: handler =>
      void joined.onError(error => {
        if (error.code === 'relay-failed') handler('relays', RELAYS_WORDS);
        else if (error.code === 'peer-connect-failed') handler('direct', DIRECT_WORDS);
      }),
    close: () => joined.leave(),
  };
}
