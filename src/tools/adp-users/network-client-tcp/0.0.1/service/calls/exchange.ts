/* How a request over TCP is exchanged: connected, what it sends sent, each text with the line end it is to have, and what
   comes back heard until the service closes the connection or nothing more came for a while. */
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
    kind: 'tcp',
    /* an IPv6 address stands between brackets, as in every address with a port */
    address: `tcp://${host.includes(':') && !host.startsWith('[') ? `[${host}]` : host}:${asText(request.port)}`,
    timeoutMs: Number(request.timeout ?? 10) * 1000,
    secure: request.tls === true,
    untrusted: request.untrusted === true,
  };
}

const ENDINGS: Readonly<Record<string, string>> = { crlf: '\r\n', lf: '\n', none: '' };
/** What a request sends, each text with its line end. */
export const messagesOf = (request: NetRequest): Message[] =>
  ((request.messages as Message[] | undefined) ?? []).map(one =>
    one.as && one.as !== 'text' ? one : { value: one.value.replace(/\r?\n/g, ends(request) || '\n') + ends(request) },
  );
const ends = (request: NetRequest): string => ENDINGS[asText(request.ending, 'crlf')] ?? '';

export const exchange: Exchange = (request, host) =>
  talked(host.io(tool), connects(request), messagesOf(request), { quietMs: Number(request.quiet ?? 500) }, true);
