/* What a new WebSocket Client starts with: a request that can be sent at once, to a service that says back what it is
   sent. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { NetDocument } from '../../../../libraries/library-network-client/0.0.1/disk/public';

export const newExampleFile = (): NetDocument => ({
  client: 1,
  requests: [
    {
      id: newShortGuid(),
      name: 'Say hello',
      description: 'Postman Echo says back what it is sent. Change the address to that of your own service.',
      url: 'wss://ws.postman-echo.com/raw',
      messages: [{ value: 'Hello from Plicea' }],
      checks: [{ id: newShortGuid(), of: 'text', is: 'equals', value: 'Hello from Plicea' }],
    },
  ],
});
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): NetDocument => ({ client: 1, requests: [] });
