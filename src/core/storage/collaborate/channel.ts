/* How the pages of a collaboration reach each other (spec 102, research R1, R2, R11): Trystero joins a room by its
   name, finding the other pages through public signalling relays over WebSockets (Nostr, by default) or through a
   relay of one's own, and connects them over WebRTC, through the STUN servers and a TURN server of the settings. The
   room's name is its password too, so what the relays see of the handshakes is unreadable. Nothing here knows the
   messages: a session (host.ts, guest.ts) speaks through a Wire (wire.ts), which tests give it in memory. A page loads this
   module only once it joins a room, so that Trystero is not loaded with every page. */
import { joinRoom as joinNostr } from 'trystero';
import { joinRoom as joinRelay } from '@trystero-p2p/ws-relay';
import type { Room } from 'trystero';
import { roomConfig, type Connecting, type Wire } from './wire';
import { ignored } from '../../log';

export {
  APP_ID,
  type Collaborating,
  type Connecting,
  connectingFor,
  connectingOf,
  DEFAULT_CONNECTING,
  DEFAULT_STUN,
  type From,
  RELAY_PARAMETER,
  RELAYS_PARAMETER,
  roomConfig,
  sharedViewFor,
  type Wire,
} from './wire';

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
    send: (message, to) =>
      void action.send(JSON.stringify(message), to ? { target: to } : {}).catch(ignored('collaborate/channel')),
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
      void joined.onPeerJoin(
        context => {
          handler({ peer: context.peerId, user: context.userId });
        },
        { replay: true },
      ),
    onLeave: handler =>
      void joined.onPeerLeave(context => {
        handler({ peer: context.peerId, user: context.userId });
      }),
    onTrouble: handler =>
      void joined.onError(error => {
        if (error.code === 'relay-failed') {
          handler('relays', RELAYS_WORDS);
        } else if (error.code === 'peer-connect-failed') {
          handler('direct', DIRECT_WORDS);
        }
      }),
    close: () => joined.leave(),
  };
}
