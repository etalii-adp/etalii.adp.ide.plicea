/* What a service says of itself, where it has server reflection
   (https://github.com/grpc/grpc/blob/master/doc/server-reflection.md): the names of its services, and the files they are
   declared in, so that a person needs no .proto to call it. The version of it that is asked is the first one, and the
   one before that where a service has only that. */
import { fromBinary, type FileRegistry } from '@bufbuild/protobuf';
import { FileDescriptorProtoSchema, type FileDescriptorProto } from '@bufbuild/protobuf/wkt';
import type { ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import { methodIn, OWN_FILES, read, registryOf, registryOfText, written } from '../../format/methods';
import { called, type Place } from './call';
import { nth } from '../../../../../../core/platform/present';

const PROTO = (version: string): string => `syntax = "proto3";
package grpc.reflection.${version};
service ServerReflection {
  rpc ServerReflectionInfo(stream ServerReflectionRequest) returns (stream ServerReflectionResponse);
}
message ServerReflectionRequest {
  string host = 1;
  oneof message_request {
    string file_by_filename = 3;
    string file_containing_symbol = 4;
    string list_services = 7;
  }
}
message ServerReflectionResponse {
  oneof message_response {
    FileDescriptorResponse file_descriptor_response = 4;
    ListServiceResponse list_services_response = 6;
    ErrorResponse error_response = 7;
  }
}
message FileDescriptorResponse { repeated bytes file_descriptor_proto = 1; }
message ListServiceResponse { repeated ServiceResponse service = 1; }
message ServiceResponse { string name = 1; }
message ErrorResponse { int32 error_code = 1; string error_message = 2; }
`;
interface Response {
  readonly fileDescriptorResponse?: { readonly fileDescriptorProto?: readonly string[] };
  readonly listServicesResponse?: { readonly service?: ReadonlyArray<{ readonly name: string }> };
  readonly errorResponse?: { readonly errorMessage?: string };
}
type Asked = Readonly<Partial<Record<'fileByFilename' | 'fileContainingSymbol' | 'listServices', string>>>;

const NONE =
  'does not say what its methods are (it has no server reflection). Paste its .proto under Proto to call it.';
/* asks one question, of the version of reflection the service has */
async function ask(io: ToolCallIo, place: Place, asked: Asked, version: { now?: string }): Promise<Response> {
  for (const one of version.now ? [version.now] : ['v1', 'v1alpha']) {
    const registry = registryOfText(PROTO(one));
    const method = methodIn(registry, `grpc.reflection.${one}.ServerReflection/ServerReflectionInfo`);
    const answer = await called(io, place, `${method.parent.typeName}/${method.name}`, [
      written(method.input, JSON.stringify(asked), registry),
    ]);
    if (answer.status === 'UNIMPLEMENTED') {
      continue;
    }
    if (!answer.messages.length) {
      throw new Error(
        `${place.address} did not say what its methods are: ${answer.status} ${answer.message}`.trim() + '.',
      );
    }
    version.now = one;
    return JSON.parse(read(method.output, nth(answer.messages, 0), registry)) as Response;
  }
  throw new Error(`${place.address} ${NONE}`);
}

/** The names of the services a service has. */
export async function servicesAt(io: ToolCallIo, place: Place, version: { now?: string } = {}): Promise<string[]> {
  const answer = await ask(io, place, { listServices: '*' }, version);
  return (answer.listServicesResponse?.service ?? [])
    .map(one => one.name)
    .filter(name => !name.startsWith('grpc.reflection.'));
}
/** A service with the messages of its methods, as the service that has it says it. */
export async function registryAt(
  io: ToolCallIo,
  place: Place,
  service: string,
  version: { now?: string } = {},
): Promise<FileRegistry> {
  const files = new Map<string, FileDescriptorProto>();
  const take = async (asked: Asked): Promise<FileDescriptorProto[]> => {
    const answer = await ask(io, place, asked, version);
    if (answer.errorResponse) {
      throw new Error(`${place.address} knows no ${service}: ${answer.errorResponse.errorMessage ?? 'not found'}.`);
    }
    return (answer.fileDescriptorResponse?.fileDescriptorProto ?? []).map(one => {
      const file = fromBinary(
        FileDescriptorProtoSchema,
        Uint8Array.from(atob(one), letter => letter.charCodeAt(0)),
      );
      files.set(file.name, file);
      return file;
    });
  };
  const own = (await take({ fileContainingSymbol: service })).find(file =>
    file.service.some(one => [file.package, one.name].filter(Boolean).join('.') === service),
  );
  if (!own) {
    throw new Error(`${place.address} knows no ${service}.`);
  }
  /* a service answers the file alone, or with those it imports: the rest is asked one by one */
  const wanted = [...own.dependency];
  const asked = new Set<string>();
  for (let name = wanted.shift(); name !== undefined; name = wanted.shift()) {
    if (!asked.has(name) && !OWN_FILES.has(name)) {
      asked.add(name);
      if (!files.has(name)) {
        await take({ fileByFilename: name });
      }
      wanted.push(...(files.get(name)?.dependency ?? []));
    }
  }
  return registryOf([...[...files.values()].filter(file => file !== own), own]);
}
