/* How a request over UDP is exchanged: its datagrams sent, and as many heard as it waits for. */
import type { SocketAsked } from '../../../../../../core/platform/service/tool-service';
import {
  type Exchange,
  type Message,
  type NetRequest,
  talked,
} from '../../../../../libraries/library-network-client/0.0.1/public';
import { tool } from '../../tool';
import { asText } from '../../../../../../core/platform/texts/as-text';

/** What a request opens. */
export function connects(request: NetRequest): SocketAsked {
  const host = asText(request.host).trim();
  if (!host || !request.port) {
    throw new Error(`"${request.name}" has no ${host ? 'port' : 'host'} yet.`);
  }
  return {
    kind: 'udp',
    /* an IPv6 address stands between brackets, as in every address with a port */
    address: `udp://${host.includes(':') && !host.startsWith('[') ? `[${host}]` : host}:${asText(request.port)}`,
    timeoutMs: Number(request.timeout ?? 5) * 1000,
  };
}

export const exchange: Exchange = (request, host) =>
  talked(host.io(tool), connects(request), (request.messages as Message[] | undefined) ?? [], {
    answers: Number(request.answers ?? 1),
  });
