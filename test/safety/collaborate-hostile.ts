/* A page that takes part in a collaboration as a guest that does not keep the rules (spec 102, T020): it speaks to
   the host straight through the channel, with what messages it likes, and keeps what the host answers. The safety
   test bundles it and drives it from the browser. */
/* the sets a page is given: this runs in a page */
import '../../src/core/client/portal/tools-given';
import { wireOf } from '../../src/core/storage/collaborate/channel';
import { linkOf } from '../../src/core/storage/collaborate/link';

interface Heard {
  t?: string;
  code?: string;
  document?: string;
}

const heard: Heard[] = [];
let send: (message: unknown) => void = () => undefined;

/* joins the room of a link through a relay, and asks to join with the link's code where join is set */
function start(hash: string, relay: string, join = true): Promise<void> {
  const parts = linkOf(hash);
  if ('wrong' in parts) {
    throw new Error('not a link');
  }
  const wire = wireOf(parts.room, { ownRelays: [relay], stun: [] });
  wire.onMessage(message => heard.push(message as Heard));
  return new Promise(done => {
    wire.onJoin(from => {
      if (from.user !== parts.host) {
        return;
      }
      send = message => {
        wire.send(message, from.peer);
      };
      if (join) {
        send({ v: 1, t: 'join', link: parts.link, name: 'Mallory' });
      }
      done();
    });
  });
}

Object.assign(window, {
  hostile: {
    start,
    send: (message: unknown) => {
      send(message);
    },
    heard,
  },
});
