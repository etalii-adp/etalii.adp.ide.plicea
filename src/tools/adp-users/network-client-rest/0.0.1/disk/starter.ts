/* What a new REST API Client starts with: a request that can be sent at once, to a service that answers what it was
   sent, with a check to change. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { NetDocument } from '../../../../libraries/library-network-client/0.0.1/disk/public';

export const newExampleFile = (): NetDocument => ({
  client: 1,
  variables: [{ id: newShortGuid(), name: 'service', value: 'https://postman-echo.com' }],
  requests: [
    {
      id: newShortGuid(),
      name: 'Say hello',
      description: 'Postman Echo answers what it was sent. Change the address to that of your own API.',
      url: '{{service}}/get',
      params: [{ name: 'hello', value: 'world' }],
      checks: [
        { id: newShortGuid(), of: 'status', is: 'equals', value: '200' },
        { id: newShortGuid(), of: 'json', at: 'args.hello', is: 'equals', value: 'world' },
      ],
    },
  ],
});
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): NetDocument => ({ client: 1, requests: [] });
