/* One gRPC call over HTTP/2 (https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md): the messages sent, those
   answered, and the status it ended with, which comes after them. */
import { headerOf } from '../../../../libraries/library-network-client/0.0.1/public';
import { MOST_HEARD } from '../../../../libraries/library-network-client/0.0.1/backend/public';
import type { HttpAnswered, ToolCallIo } from '../../../../../core/platform/service/tool-service';
import { framed, STATUSES, unframed } from '../model/methods';

export interface Place {
  readonly address: string;
  readonly tls: boolean;
  readonly untrusted: boolean;
  readonly timeoutMs: number;
  readonly metadata: ReadonlyArray<readonly [string, string]>;
}
export interface Called {
  readonly status: string;
  readonly message: string;
  readonly messages: readonly Uint8Array[];
  readonly answer: HttpAnswered;
  readonly cut: boolean;
}

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
/** Calls a method, pkg.Service/Method, with messages. */
export async function called(
  io: ToolCallIo,
  place: Place,
  method: string,
  messages: readonly Uint8Array[],
): Promise<Called> {
  const frames = messages.map(framed);
  const body = new Uint8Array(frames.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  for (const one of frames) {
    body.set(one, at);
    at += one.length;
  }
  const answer = await io.call({
    address: `${place.tls ? 'https' : 'http'}://${place.address}/${method}`,
    method: 'POST',
    headers: [
      ['content-type', 'application/grpc+proto'],
      ['te', 'trailers'],
      ['grpc-accept-encoding', 'identity'],
      ['grpc-timeout', `${place.timeoutMs}m`],
      ['user-agent', 'grpc-plicea/1.0'],
      ...place.metadata,
    ],
    body,
    timeoutMs: place.timeoutMs,
    most: MOST_HEARD,
    http2: true,
    untrusted: place.untrusted,
  });
  const found = headerOf(answer.trailers, 'grpc-status') ?? headerOf(answer.headers, 'grpc-status');
  const type = headerOf(answer.headers, 'content-type') ?? '';
  if (found === undefined && (answer.status !== 200 || !type.startsWith('application/grpc'))) {
    throw new Error(
      `${place.address} speaks no gRPC there: it answered HTTP ${answer.status}${type ? ` with ${type}` : ''}.`,
    );
  }
  const { messages: received, cut } = unframed(answer.body);
  return {
    /* a stream that did not end in time, or was longer than is kept, has no status yet */
    status: found === undefined ? 'DEADLINE_EXCEEDED' : (STATUSES[Number(found)] ?? found),
    message: decoded(headerOf(answer.trailers, 'grpc-message') ?? headerOf(answer.headers, 'grpc-message') ?? ''),
    messages: received,
    answer,
    cut: cut || answer.cut,
  };
}
