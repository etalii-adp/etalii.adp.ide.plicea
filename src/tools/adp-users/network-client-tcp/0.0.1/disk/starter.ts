/* What a new TCP Client starts with: a request that can be sent at once, a question to the WHOIS service of IANA, which
   answers a line of text (RFC 3912). */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { NetDocument } from '../../../../libraries/library-network-client/0.0.1/disk/public';

export const newExampleFile = (): NetDocument => ({
  client: 1,
  requests: [
    {
      id: newShortGuid(),
      name: 'Who runs .org',
      description:
        'WHOIS takes a name on a line and answers in text. Change the host and the port to those of your own service.',
      host: 'whois.iana.org',
      port: 43,
      messages: [{ value: 'org' }],
      checks: [{ id: newShortGuid(), of: 'text', is: 'contains', value: 'domain:       ORG' }],
    },
  ],
});
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): NetDocument => ({ client: 1, requests: [] });
