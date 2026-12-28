/* How a gRPC call is exchanged: its method found in the .proto of the request or asked of the service, its messages
   written from JSON, and what is answered read back into it. */
import {
  bodyOf,
  type Exchange,
  type Message,
  type NetRequest,
  noteOf,
  type Pair,
  type Said,
  type Suggestion,
} from '../../../../../libraries/library-network-client/0.0.1/public';
import type { ToolCallIo, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import type { FileRegistry } from '@bufbuild/protobuf';
import {
  kindSaid,
  methodIn,
  methodsOf,
  nameOf,
  partsOf,
  read,
  registryOfText,
  templateOf,
  written,
} from '../../format/methods';
import { tool } from '../../tool';
import { called, type Place } from './call';
import { registryAt, servicesAt } from './reflection';
import { asText } from '../../../../../../core/platform/texts/as-text';

/** Where a request goes, with what goes with every call. */
export function placeOf(request: NetRequest): Place {
  const said = asText(request.address).trim();
  if (!said) {
    throw new Error(`"${request.name}" has no address yet.`);
  }
  const [, scheme, address] = /^(?:(https?|grpcs?):\/\/)?([^/]+)\/?$/.exec(said) ?? [];
  if (!address) {
    throw new Error(`"${said}" is no address of a gRPC service: it is a host and a port, as grpc.example.org:443.`);
  }
  const tls = scheme ? scheme === 'https' || scheme === 'grpcs' : request.tls !== false;
  return {
    address,
    tls,
    untrusted: request.untrusted === true,
    timeoutMs: Number(request.timeout ?? 15) * 1000,
    metadata: ((request.metadata as Pair[] | undefined) ?? [])
      .filter(one => one.name && !one.off)
      .map(one => [one.name.trim().toLowerCase(), one.value] as const),
  };
}
const textOf = (request: NetRequest): string => asText(request.proto).trim();
const servicesOf = (request: NetRequest, io: ToolCallIo, service: string): Promise<FileRegistry> =>
  textOf(request) ? Promise.resolve(registryOfText(textOf(request))) : registryAt(io, placeOf(request), service);
const online = (host: ToolServiceHost): void => {
  if (host.offered.online) {
    throw new Error('A browser speaks no gRPC. Plicea on your own computer does.');
  }
};

export const exchange: Exchange = async (request, host) => {
  online(host);
  const io = host.io(tool);
  const place = placeOf(request);
  const started = performance.now();
  const named = asText(request.method);
  const registry = await servicesOf(request, io, partsOf(named).service);
  const method = methodIn(registry, named);
  const texts = ((request.messages as Message[] | undefined) ?? []).map(one => one.value);
  const isStream = method.methodKind === 'client_streaming' || method.methodKind === 'bidi_streaming';
  if (!isStream && texts.length > 1) {
    throw new Error(`${nameOf(method)} takes one message, and the request has ${texts.length}.`);
  }
  const sending = isStream || texts.length ? texts : ['{}'];
  const messages = sending.map(text => written(method.input, text, registry));
  /* what it took to ask the service of its methods is not the time of the call */
  const asked = Math.round(performance.now() - started);
  const answer = await called(io, place, nameOf(method), messages);
  const received = answer.messages.map(one => ({
    ...bodyOf(read(method.output, one, registry), 'application/json'),
    size: one.length,
  }));
  const first = answer.answer.took.first ?? answer.answer.took.all;
  const log: Said[] = [
    {
      at: 0,
      way: 'note',
      body: noteOf(
        `${nameOf(method)}, ${kindSaid(method)}${textOf(request) ? '' : `; the service said what its messages are in ${asked} ms`}`,
      ),
    },
    ...sending.map((text): Said => ({ at: 0, way: 'sent', body: bodyOf(text) })),
    ...received.map((body): Said => ({ at: first, way: 'heard', body })),
    {
      at: answer.answer.took.all,
      way: 'note',
      body: noteOf([answer.status, answer.message].filter(Boolean).join(': ')),
    },
  ];
  return {
    status: answer.status,
    reason: answer.message,
    good: answer.status === 'OK',
    address: `${place.address}/${nameOf(method)}`,
    headers: answer.answer.headers,
    trailers: answer.answer.trailers,
    received,
    took: answer.answer.took,
    log,
    ...(answer.cut ? { cut: true } : {}),
  };
};

/** The methods a request may call, each with a message to fill in. */
export async function suggest(request: NetRequest, host: ToolServiceHost): Promise<Suggestion[]> {
  online(host);
  const io = host.io(tool);
  const version = {};
  const registries: FileRegistry[] = [];
  if (textOf(request)) {
    registries.push(registryOfText(textOf(request)));
  } else {
    const place = placeOf(request);
    for (const service of await servicesAt(io, place, version)) {
      registries.push(await registryAt(io, place, service, version));
    }
  }
  const found = new Map<string, Suggestion>();
  for (const method of registries.flatMap(methodsOf)) {
    found.set(nameOf(method), {
      value: nameOf(method),
      label: kindSaid(method),
      sets: { messages: [{ value: JSON.stringify(templateOf(method.input), null, 2) }] },
    });
  }
  return [...found.values()];
}
