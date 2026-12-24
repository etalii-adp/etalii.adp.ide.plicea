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
        'Eliza is a public service for trying gRPC. Change the address to that of your own service, then choose a method.',
      address: 'demo.connectrpc.com:443',
      method: 'connectrpc.eliza.v1.ElizaService/Say',
      messages: [{ value: '{ "sentence": "Hello from Plicea" }' }],
      checks: [
        { id: newShortGuid(), of: 'status', is: 'equals', value: 'OK' },
        { id: newShortGuid(), of: 'json', at: 'sentence', is: 'exists' },
      ],
    },
  ],
});
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): NetDocument => ({ client: 1, requests: [] });
