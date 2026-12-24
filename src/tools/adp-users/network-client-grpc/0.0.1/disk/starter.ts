/* What a new gRPC Client starts with: a call that can be sent at once, to a public service that says what its methods are
   itself (server reflection). */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { NetDocument } from '../../../../libraries/library-network-client/0.0.1/disk/public';

export const newExampleFile = (): NetDocument => ({
  client: 1,
  requests: [
    {
      id: newShortGuid(),
      name: 'Say hello',
      description:
        'A public service for trying gRPC. Change the address to that of your own service, then choose a method.',
      address: 'grpcb.in:9001',
      method: 'hello.HelloService/SayHello',
      messages: [{ value: '{ "greeting": "Plicea" }' }],
      checks: [
        { id: newShortGuid(), of: 'status', is: 'equals', value: 'OK' },
        { id: newShortGuid(), of: 'json', at: 'reply', is: 'contains', value: 'Plicea' },
      ],
    },
  ],
});
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): NetDocument => ({ client: 1, requests: [] });
