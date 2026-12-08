/* The far end of the wire: serves a world over a connection, one envelope in and one out. A hosted service does the
   same behind a WebSocket; here it runs in the page, so the wire can be shown and tested without one. */
import { create, fromBinary, toBinary, type MessageInitShape } from '@bufbuild/protobuf';
import { log } from '../../../../log';
import { Refused } from '../../../../storage/backend';
import { EnvelopeSchema, type Envelope, type Hello } from '../../../../storage/gen/adp/storage/v1/envelope_pb';
import type { Server, World } from '../../../common/core';
import { Connection } from '../../../common/open-levels';
import { PROTOCOL } from './client';
import type { Socket } from './socket';

/* what a service does of its own with a connection: who it says it is, what it makes of a page's hello, and a call it
   refuses before it is carried out, by throwing what it is refused with */
export interface Serving {
  peer: string;
  greeted?: (hello: Hello, connection: Connection) => void;
  allow?: (method: string, connection: Connection) => void | Promise<void>;
}

export const serve = (world: World, socket: Socket): void => {
  serveOn(world.server, socket, { peer: 'in-page service' });
};

/* serves what answers the calls over one connection, and gives that connection */
export function serveOn(server: Server, socket: Socket, serving: Serving): Connection {
  const send = (kind: MessageInitShape<typeof EnvelopeSchema>['kind']): void =>
    socket.send(toBinary(EnvelopeSchema, create(EnvelopeSchema, { kind })));
  /* what changes is told to every connection, in the order it happened, and of the hierarchy what is in the levels the
     connection holds open; a command's own changes leave before its answer does */
  const connection = new Connection();
  const stop = server.watch(event => send({ case: 'event', value: event }), connection);
  socket.onclose = stop;
  socket.onmessage = data => {
    let envelope: Envelope;
    try {
      envelope = fromBinary(EnvelopeSchema, data);
    } catch {
      socket.close();
      return;
    }
    const { kind } = envelope;
    if (kind.case === 'hello') {
      serving.greeted?.(kind.value, connection);
      send({ case: 'hello', value: { protocol: PROTOCOL, peer: serving.peer } });
    } else if (kind.case === 'ping') send({ case: 'pong', value: { nonce: kind.value.nonce } });
    else if (kind.case === 'request') {
      const { id, method, message } = kind.value;
      const answered = new Promise<void>(allowed => {
        allowed(serving.allow?.(method, connection));
      }).then(() => server.handle(method, message, id, connection));
      answered.then(
        result => send({ case: 'response', value: { id, outcome: { case: 'result', value: result } } }),
        (error: unknown) => {
          /* a call that failed with something no store refused it with is a fault of the service, and is written down */
          if (!(error instanceof Refused)) log.error('service', `${method} failed`, error);
          send({
            case: 'response',
            value: {
              id,
              outcome:
                error instanceof Refused
                  ? {
                      case: 'refusal',
                      value: {
                        code: error.code,
                        message: error.message,
                        actionLabel: error.actionLabel,
                        actionMethod: error.actionMethod,
                      },
                    }
                  : { case: 'fault', value: { message: error instanceof Error ? error.message : String(error) } },
            },
          });
        },
      );
    }
    /* a cancel has nothing to stop: every call is answered at once */
  };
  return connection;
}
