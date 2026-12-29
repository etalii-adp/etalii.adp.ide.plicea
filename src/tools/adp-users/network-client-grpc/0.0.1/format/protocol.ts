/* What a call of a gRPC method says: the address of the service, the method, the messages it is sent in JSON, the metadata
   beside them, and the .proto that says what a message is made of, where the service does not say so itself. The page,
   the checks, the agent functions and the sharing are made of it (library-network-client, model/protocol.ts). */
import type { Protocol } from '../../../../libraries/library-network-client/0.0.1/public';

export const protocol: Protocol = {
  type: 'adp/network-client-grpc',
  kind: 'network-client-grpc',
  label: 'gRPC client',
  agent: 'grpc_client',
  about:
    'A gRPC client holds saved calls of the methods of gRPC services: each the address of a service, a method, its messages in JSON and its metadata, and the checks that say when its answer is valid. What a message is made of is asked of the service, or read from a .proto text where the service does not say it. List the methods with suggest before you add a call.',
  fields: [
    {
      key: 'address',
      label: 'Address',
      form: 'line',
      needed: true,
      hint: 'grpc.example.org:443',
      about: 'The host and the port of the service, as grpc.example.org:443.',
    },
    {
      key: 'method',
      label: 'Method',
      form: 'line',
      needed: true,
      hint: 'package.Service/Method',
      suggests: true,
      about: 'The method, as helloworld.Greeter/SayHello.',
    },
    {
      key: 'messages',
      label: 'Messages',
      form: 'messages',
      tab: 'Messages',
      plain: true,
      about:
        'The messages in JSON, as protobuf says a message in JSON: one, or several where the method takes a stream of them.',
    },
    {
      key: 'metadata',
      label: 'Metadata',
      form: 'pairs',
      tab: 'Metadata',
      about: 'The metadata that goes with the call, which is what gRPC calls headers.',
    },
    {
      key: 'proto',
      label: 'Proto',
      form: 'text',
      tab: 'Proto',
      hint: 'Empty: the service is asked what its methods are (server reflection). Paste a .proto here for one that does not say.',
      about:
        'The text of a .proto file that declares the service and its messages. Leave it out where the service has server reflection, which says them itself.',
    },
    {
      key: 'tls',
      label: 'TLS',
      form: 'flag',
      tab: 'Options',
      usual: true,
      about: 'Whether TLS is spoken; true where it is not said. A service on your own computer often speaks none.',
    },
    {
      key: 'timeout',
      label: 'Time to answer (s)',
      form: 'number',
      tab: 'Options',
      usual: 15,
      least: 1,
      most: 300,
      about: 'How many seconds the call may take, a stream included; 15 where it is not said.',
    },
    {
      key: 'untrusted',
      label: 'Accept any certificate',
      form: 'flag',
      tab: 'Options',
      usual: false,
      about: 'Whether a certificate this computer does not trust is accepted, as that of a server of your own.',
    },
  ],
  badge: () => 'gRPC',
  address: request => [request.address, request.method].filter(Boolean).join('/'),
  measures: ['status', 'json', 'schema', 'text', 'header', 'count', 'time', 'size'],
  status: 'Status, as OK',
  usually: 'its status is OK',
};
