/* How a request over a WebSocket is exchanged: opened, its messages sent, and as many heard as it waits for. */
import type { SocketAsked } from '../../../../../core/platform/service/tool-service';
import type { Message, NetRequest, Pair } from '../../../../libraries/library-network-client/0.0.1/public';
import { talked, type Exchange } from '../../../../libraries/library-network-client/0.0.1/backend/public';
import { tool } from '../tool';

/** What a request opens. */
export function connects(request: NetRequest): SocketAsked {
  const address = String(request.url ?? '').trim();
  if (!address) {
    throw new Error(`"${request.name}" has no address yet.`);
  }
  return {
    kind: 'websocket',
    address,
    headers: ((request.headers as Pair[] | undefined) ?? [])
      .filter(one => one.name && !one.off)
      .map(one => [one.name.trim(), one.value] as const),
    protocols: String(request.protocols ?? '')
      .split(',')
      .map(one => one.trim())
      .filter(Boolean),
    timeoutMs: Number(request.timeout ?? 10) * 1000,
    untrusted: request.untrusted === true,
  };
}
export const exchange: Exchange = (request, host) =>
  talked(host.io(tool), connects(request), (request.messages as Message[] | undefined) ?? [], {
    answers: Number(request.answers ?? 1),
  });
