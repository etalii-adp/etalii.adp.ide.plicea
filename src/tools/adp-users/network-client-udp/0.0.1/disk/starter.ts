/* What a new UDP Client starts with: a request that can be sent at once, a question to a public name server in the bytes
   DNS is asked in (RFC 1035): the IPv4 addresses of example.org. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { NetDocument } from '../../../../libraries/library-network-client/0.0.1/disk/public';

export const newExampleFile = (): NetDocument => ({
  client: 1,
  requests: [
    {
      id: newShortGuid(),
      name: 'Look up example.org',
      description:
        'A DNS question in its bytes: an id (2a01), one question, the name example.org, its type A. The answer begins with the same id.',
      host: '1.1.1.1', // NOSONAR -- what a new request holds in its Host field until its user writes another
      port: 53,
      messages: [{ value: '2a01 0100 0001 0000 0000 0000 07 6578616d706c65 03 6f7267 00 0001 0001', as: 'hex' }],
      checks: [{ id: newShortGuid(), of: 'hex', is: 'contains', value: '2a 01 81 80' }],
    },
  ],
});
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): NetDocument => ({ client: 1, requests: [] });
