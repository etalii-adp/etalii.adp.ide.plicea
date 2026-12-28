/* The methods of gRPC services and the messages they take and answer: made of the descriptions of the files they are
   declared in, whether those were read from a .proto text (proto.ts) or answered by the service (service/calls/reflection.ts);
   and a message written from JSON and read back into it, as protobuf's own JSON says it. */
import {
  createFileRegistry,
  fromBinary,
  fromJson,
  ScalarType,
  toBinary,
  toJson,
  type DescField,
  type DescMessage,
  type DescMethod,
  type FileRegistry,
  type JsonValue,
} from '@bufbuild/protobuf';
import {
  file_google_protobuf_any,
  file_google_protobuf_descriptor,
  file_google_protobuf_duration,
  file_google_protobuf_empty,
  file_google_protobuf_field_mask,
  file_google_protobuf_struct,
  file_google_protobuf_timestamp,
  file_google_protobuf_wrappers,
  type DescriptorProto,
  type FileDescriptorProto,
} from '@bufbuild/protobuf/wkt';
import { jsonNameOf } from './proto-words';
import { readProto } from './proto';
import { nth } from '../../../../../core/platform/present';

/** The files protobuf brings itself, by their paths. */
export const OWN_FILES: ReadonlyMap<string, FileDescriptorProto> = new Map(
  [
    file_google_protobuf_any,
    file_google_protobuf_descriptor,
    file_google_protobuf_duration,
    file_google_protobuf_empty,
    file_google_protobuf_field_mask,
    file_google_protobuf_struct,
    file_google_protobuf_timestamp,
    file_google_protobuf_wrappers,
  ].map(file => [file.proto.name, file.proto]),
);

/* A service may say its messages without the names their fields have in JSON, which are then those protoc makes. */
function named(messages: readonly DescriptorProto[]): void {
  for (const message of messages) {
    for (const field of message.field) {
      field.jsonName ||= jsonNameOf(field.name);
    }
    named(message.nestedType);
  }
}
/** The services of files, with everything they are made of: the last is the one asked for, the others what it imports. */
export function registryOf(files: readonly FileDescriptorProto[]): FileRegistry {
  const byName = new Map([...OWN_FILES, ...files.map(file => [file.name, file] as const)]);
  files.forEach(file => {
    named(file.messageType);
  });
  const wanted = files.at(-1);
  if (!wanted) {
    throw new Error('There is no .proto to read the methods from.');
  }
  return createFileRegistry(wanted, name => byName.get(name));
}
export const registryOfText = (proto: string): FileRegistry => registryOf([readProto(proto, OWN_FILES)]);

const ofGoogle = (name: string): boolean => name.startsWith('grpc.reflection.');
/** Every method of the services, but those of reflection itself. */
export const methodsOf = (registry: FileRegistry): DescMethod[] =>
  [...registry].flatMap(one => (one.kind === 'service' && !ofGoogle(one.typeName) ? one.methods : []));
/** A method as it is called: pkg.Service/Method. */
export const nameOf = (method: DescMethod): string => `${method.parent.typeName}/${method.name}`;
/** The name of a method taken apart, however a person writes it: with a slash before it, or a dot in its place. */
export function partsOf(method: string): { service: string; method: string } {
  const [, service, name] = /^\/?([\w.]+)[/.](\w+)$/.exec(method.trim()) ?? [];
  if (!service || !name) {
    throw new Error(`"${method}" is no method: it is the service and the method, as helloworld.Greeter/SayHello.`);
  }
  return { service, method: name };
}
/** The method a person names, among those of services. */
export function methodIn(registry: FileRegistry, named: string): DescMethod {
  const { service, method } = partsOf(named);
  const found = registry.getService(service);
  if (!found) {
    const others = [...new Set(methodsOf(registry).map(one => one.parent.typeName))];
    throw new Error(
      `There is no service called ${service}. ${others.length ? `There is ${others.join(', ')}.` : ''}`.trim(),
    );
  }
  const one = found.methods.find(each => each.name === method);
  if (!one) {
    throw new Error(
      `${service} has no method called ${method}. It has ${found.methods.map(each => each.name).join(', ')}.`,
    );
  }
  return one;
}

const KINDS = {
  unary: 'one message, one answer',
  server_streaming: 'one message, a stream of answers',
  client_streaming: 'a stream of messages, one answer',
  bidi_streaming: 'a stream of messages, a stream of answers',
} as const;
export const kindSaid = (method: DescMethod): string => KINDS[method.methodKind];

const LONG = new Set([ScalarType.INT64, ScalarType.UINT64, ScalarType.SINT64, ScalarType.FIXED64, ScalarType.SFIXED64]);
/* what the messages protobuf brings itself are in JSON */
const OWN: Readonly<Record<string, JsonValue>> = {
  'google.protobuf.Timestamp': '2026-01-01T00:00:00Z',
  'google.protobuf.Duration': '1s',
  'google.protobuf.FieldMask': '',
  'google.protobuf.Empty': {},
  'google.protobuf.Struct': {},
  'google.protobuf.Any': {},
  'google.protobuf.ListValue': [],
  'google.protobuf.Value': null,
};
/** A message in JSON with every field it has, for a person to fill in; of a oneof its first. */
export function templateOf(message: DescMessage, within: readonly string[] = []): JsonValue {
  const own = Object.hasOwn(OWN, message.typeName) ? OWN[message.typeName] : undefined;
  if (own !== undefined) {
    return own;
  }
  if (message.typeName.startsWith('google.protobuf.') && message.typeName.endsWith('Value')) {
    return scalarOf(nth(message.fields, 0));
  }
  if (within.includes(message.typeName) || within.length > 5) {
    return {};
  }
  const inside = [...within, message.typeName];
  const one = (field: DescField): JsonValue =>
    field.message ? templateOf(field.message, inside) : field.enum ? nth(field.enum.values, 0).name : scalarOf(field);
  return Object.fromEntries(
    message.fields
      .filter(field => !field.oneof || field.oneof.fields[0] === field)
      .map(field => [
        field.jsonName,
        field.fieldKind === 'list' ? [one(field)] : field.fieldKind === 'map' ? {} : one(field),
      ]),
  );
}
function scalarOf(field: DescField): JsonValue {
  const { scalar } = field as { scalar?: ScalarType };
  if (scalar === ScalarType.STRING || scalar === ScalarType.BYTES) {
    return '';
  }
  return scalar === ScalarType.BOOL ? false : scalar !== undefined && LONG.has(scalar) ? '0' : 0;
}

/** A message written from its JSON. */
export function written(message: DescMessage, json: string, registry: FileRegistry): Uint8Array {
  let read: JsonValue;
  try {
    read = JSON.parse(json.trim() || '{}') as JsonValue;
  } catch (error) {
    throw new Error(`The message is no JSON: ${error instanceof Error ? error.message : String(error)}.`, {
      cause: error,
    });
  }
  try {
    return toBinary(message, fromJson(message, read, { registry }));
  } catch (error) {
    throw new Error(
      `The message is no ${message.typeName}: ${error instanceof Error ? error.message : String(error)}.`,
      { cause: error },
    );
  }
}
/** A message read into JSON, with the fields that have the value nothing gives them. */
export const read = (message: DescMessage, bytes: Uint8Array, registry: FileRegistry): string =>
  JSON.stringify(toJson(message, fromBinary(message, bytes), { registry, alwaysEmitImplicit: true }));

/** A message as gRPC sends it: whether it is packed, its length, and itself. */
export function framed(message: Uint8Array): Uint8Array {
  const frame = new Uint8Array(message.length + 5);
  new DataView(frame.buffer).setUint32(1, message.length);
  frame.set(message, 5);
  return frame;
}
/** The messages of a body, and whether the last one was cut off. */
export function unframed(body: Uint8Array): { messages: Uint8Array[]; cut: boolean } {
  const messages: Uint8Array[] = [];
  let at = 0;
  while (at + 5 <= body.length) {
    if (body[at] !== 0) {
      throw new Error('The service answered a compressed message, which it was not asked for.');
    }
    const length = new DataView(body.buffer, body.byteOffset + at + 1, 4).getUint32(0);
    if (at + 5 + length > body.length) {
      break;
    }
    messages.push(body.subarray(at + 5, at + 5 + length));
    at += 5 + length;
  }
  return { messages, cut: at < body.length };
}

/** The statuses a gRPC call ends with, by their numbers. */
export const STATUSES = [
  'OK',
  'CANCELLED',
  'UNKNOWN',
  'INVALID_ARGUMENT',
  'DEADLINE_EXCEEDED',
  'NOT_FOUND',
  'ALREADY_EXISTS',
  'PERMISSION_DENIED',
  'RESOURCE_EXHAUSTED',
  'FAILED_PRECONDITION',
  'ABORTED',
  'OUT_OF_RANGE',
  'UNIMPLEMENTED',
  'INTERNAL',
  'UNAVAILABLE',
  'DATA_LOSS',
  'UNAUTHENTICATED',
] as const;
