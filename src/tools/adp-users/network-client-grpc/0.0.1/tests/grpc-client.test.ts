/* The gRPC Client against a service on this computer that is written with the same messages: a call with a .proto text,
   one whose messages the service says itself, streams, and a call that is refused; and the reading of .proto texts. */
import assert from 'node:assert/strict';
import { create, fromBinary, toBinary, toJson } from '@bufbuild/protobuf';
import { FileDescriptorProtoSchema } from '@bufbuild/protobuf/wkt';
import { createServer, type Http2Server, type ServerHttp2Stream } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { Answer, Suggestion } from '../../../../libraries/library-network-client/0.0.1/public';
import { findingsOf } from '../../../../libraries/library-network-client/0.0.1/format/findings';
import { textIn } from '../../../../libraries/library-network-client/0.0.1/format/rules';
import { clientHost, made, one } from '../../../../libraries/library-network-client/0.0.1/tests/client-host';
import { newExampleFile } from '../disk/starter';
import {
  framed,
  methodIn,
  methodsOf,
  nameOf,
  OWN_FILES,
  read,
  registryOfText,
  templateOf,
  unframed,
  written,
} from '../format/methods';
import { readProto } from '../format/proto';
import { protocol } from '../format/protocol';
import { calls } from '../service/calls/calls';
import { leading, nth } from '../../../../../core/platform/present';

const PROTO = `
// a service for the tests
syntax = "proto3";
package shop.v1;
import "google/protobuf/timestamp.proto";
option java_package = "org.example; not a statement";
/* what is sold */
message Item {
  enum Size { option allow_alias = true; SMALL = 0; TALL = 1 [deprecated = true]; }
  string item_name = 1;
  int64 price = 2 [json_name = "cents"];
  repeated string tags = 3;
  map<string, Size> sizes = 4;
  oneof kind { string book = 5; Part part = 6; }
  message Part { optional int32 number = 1; }
  google.protobuf.Timestamp since = 7;
  reserved 8, 9 to 11;
  reserved "old";
}
message Named { string name = 1; }
service Shop {
  option (some.thing) = { a: 1 };
  rpc Get (Named) returns (Item);
  rpc List (Named) returns (stream Item) { option (google.api.http) = { get: "/v1/items" }; }
  rpc Add (stream Named) returns (Named) {}
  rpc Refuse (Named) returns (Item);
}
`;
const registry = registryOfText(PROTO);
const file = readProto(PROTO, OWN_FILES);
/* the service says its messages without the names of their fields in JSON, as some do */
nth(nth(file.messageType, 1).field, 0).jsonName = '';
const REFLECTION = `syntax = "proto3"; package grpc.reflection.v1alpha;
service ServerReflection { rpc ServerReflectionInfo(stream Ask) returns (stream Told); }
message Ask { string file_by_filename = 3; string file_containing_symbol = 4; string list_services = 7; }
message Told { oneof r { Files file_descriptor_response = 4; Services list_services_response = 6; } }
message Files { repeated bytes file_descriptor_proto = 1; }
message Services { repeated Service service = 1; }
message Service { string name = 1; }`;
const reflection = registryOfText(REFLECTION);

let server: Http2Server;
let address = '';
const heard: Array<Record<string, unknown>> = [];
function answer(stream: ServerHttp2Stream, messages: readonly Uint8Array[], status = '0', message = ''): void {
  stream.respond({ ':status': 200, 'content-type': 'application/grpc' }, { waitForTrailers: true });
  stream.on('wantTrailers', () => {
    stream.sendTrailers({ 'grpc-status': status, ...(message ? { 'grpc-message': message } : {}) });
  });
  for (const one of messages) {
    stream.write(framed(one));
  }
  stream.end();
}
before(async () => {
  server = createServer();
  server.on('stream', (stream, headers) => {
    const parts: Buffer[] = [];
    stream.on('data', part => parts.push(part as Buffer));
    stream.on('end', () => {
      const path = headers[':path']?.slice(1) ?? '';
      const { messages } = unframed(new Uint8Array(Buffer.concat(parts)));
      if (path === 'grpc.reflection.v1alpha.ServerReflection/ServerReflectionInfo') {
        const method = methodIn(reflection, path);
        const asked = JSON.parse(read(method.input, nth(messages, 0), reflection)) as Record<string, string>;
        const told = asked.listServices
          ? { listServicesResponse: { service: [{ name: 'shop.v1.Shop' }] } }
          : {
              fileDescriptorResponse: {
                fileDescriptorProto: [Buffer.from(toBinary(FileDescriptorProtoSchema, file)).toString('base64')],
              },
            };
        answer(stream, [written(method.output, JSON.stringify(told), reflection)]);
        return;
      }
      if (path.startsWith('grpc.reflection.')) {
        answer(stream, [], '12');
        return;
      }
      const method = methodIn(registry, path);
      const names = messages.map(one => (JSON.parse(read(method.input, one, registry)) as { name: string }).name);
      heard.push({ path, names, who: headers['x-who'] });
      const item = (name: string): Uint8Array =>
        written(
          method.output,
          JSON.stringify({ itemName: name, cents: '9007199254740993', sizes: { a: 'TALL' } }),
          registry,
        );
      if (method.name === 'Get') {
        answer(stream, [item(nth(names, 0))]);
      } else if (method.name === 'List') {
        answer(stream, [item('a'), item('b')]);
      } else if (method.name === 'Add') {
        answer(stream, [written(method.output, JSON.stringify({ name: names.join('+') }), registry)]);
      } else {
        answer(stream, [], '7', 'not%20you');
      }
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  address = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const sent = (request: Record<string, unknown>): Promise<Answer> =>
  made(
    calls,
    'send',
    { request: 'r' },
    clientHost(() => one({ address, tls: false, timeout: 5, ...request })),
  );

test('it calls a method with the .proto of the request', async () => {
  const got = await sent({
    method: 'shop.v1.Shop/Get',
    proto: PROTO,
    messages: [{ value: '{"name":"tea"}' }],
    metadata: [{ name: 'X-Who', value: 'me' }],
    checks: [
      { id: 'a', of: 'status', is: 'equals', value: 'OK' },
      { id: 'b', of: 'json', at: 'itemName', is: 'equals', value: 'tea' },
    ],
  });
  assert.equal(got.error, undefined);
  assert.equal(got.valid, true, JSON.stringify(got.judged));
  assert.deepEqual(heard.at(-1), { path: 'shop.v1.Shop/Get', names: ['tea'], who: 'me' });
  const item = JSON.parse(textIn(nth(got.received, 0)) ?? '') as Record<string, unknown>;
  /* a number of 64 bits keeps every digit, and a field nothing was said for is there */
  assert.equal(item.cents, '9007199254740993');
  assert.deepEqual(item.sizes, { a: 'TALL' });
  assert.deepEqual(item.tags, []);
});
test('it asks the service what its methods are where there is no .proto', async () => {
  const got = await sent({ method: 'shop.v1.Shop/Get', messages: [{ value: '{"name":"tea"}' }] });
  assert.equal(got.error, undefined);
  assert.equal(got.status, 'OK');
  const host = clientHost(() => one({ address, tls: false }));
  const found = await made<Suggestion[]>(calls, 'suggest', { request: 'r' }, host);
  assert.deepEqual(
    found.map(each => each.value),
    ['shop.v1.Shop/Get', 'shop.v1.Shop/List', 'shop.v1.Shop/Add', 'shop.v1.Shop/Refuse'],
  );
  assert.match(JSON.stringify(nth(found, 0).sets), /\\"name\\"/);
});
test('it hears a stream and sends one', async () => {
  const listed = await sent({ method: 'shop.v1.Shop/List', proto: PROTO });
  assert.equal(listed.received.length, 2);
  const added = await sent({
    method: '/shop.v1.Shop/Add',
    messages: [{ value: '{"name":"a"}' }, { value: '{"name":"b"}' }],
  });
  assert.match(textIn(nth(added.received, 0)) ?? '', /a\+b/);
});
test('a call that is refused says how', async () => {
  const got = await sent({ method: 'shop.v1.Shop/Refuse', proto: PROTO });
  assert.equal(got.status, 'PERMISSION_DENIED');
  assert.equal(got.reason, 'not you');
  assert.equal(got.valid, false);
});
test('what is wrong with a call is said before it is made', async () => {
  const error = async (request: Record<string, unknown>): Promise<string> =>
    (await sent({ proto: PROTO, method: 'shop.v1.Shop/Get', ...request })).error ?? '';
  assert.match(await error({ method: 'Get' }), /helloworld\.Greeter/);
  assert.match(await error({ method: 'shop.v1.Shop/Got' }), /It has Get, List/);
  assert.match(await error({ messages: [{ value: '{"nam":"x"}' }] }), /nam/);
  assert.match(await error({ messages: [{ value: '{' }] }), /no JSON/);
  assert.match(await error({ proto: 'message A {\n  string a 1;\n}' }), /on line 2/);
  assert.match(await error({ proto: 'message A { B b = 1; }' }), /no message or enum called B/);
});
test('a .proto text is read into what protobuf writes messages with', () => {
  const [item] = leading(file.messageType, 1);
  assert.deepEqual(
    item.field.map(field => [field.name, field.jsonName, field.number]),
    [
      ['item_name', 'itemName', 1],
      ['price', 'cents', 2],
      ['tags', 'tags', 3],
      ['sizes', 'sizes', 4],
      ['book', 'book', 5],
      ['part', 'part', 6],
      ['since', 'since', 7],
    ],
  );
  assert.deepEqual(file.dependency, ['google/protobuf/timestamp.proto']);
  assert.deepEqual(methodsOf(registry).map(nameOf).length, 4);
  const shape = registry.getMessage('shop.v1.Item');
  assert.ok(shape);
  assert.deepEqual(templateOf(shape), {
    itemName: '',
    cents: '0',
    tags: [''],
    sizes: {},
    book: '',
    since: '2026-01-01T00:00:00Z',
  });
  /* what is written of it is read back the same */
  const text = '{"part":{"number":0},"since":"2026-12-24T10:00:00Z"}';
  assert.deepEqual(toJson(shape, fromBinary(shape, written(shape, text, registry)), { registry }), JSON.parse(text));
  assert.ok(create(shape));
});
test('proto2 is read too', () => {
  const old = registryOfText('package a; message M { required string s = 1; repeated int32 n = 2 [packed = true]; }');
  const shape = old.getMessage('a.M');
  assert.ok(shape);
  assert.deepEqual([...written(shape, '{"s":"x","n":[1,2]}', old)], [10, 1, 120, 18, 2, 1, 2]);
});
test('a new one has nothing wrong with it', () => {
  assert.deepEqual(findingsOf(protocol, newExampleFile()), []);
});
