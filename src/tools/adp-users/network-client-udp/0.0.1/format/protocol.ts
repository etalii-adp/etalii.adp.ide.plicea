/* What a request over UDP says: the host and the port, the datagrams it sends as text or bytes, and how many it waits for. The page, the checks, the agent functions and the sharing are made of it
   (library-network-client, model/protocol.ts). */
import type { Protocol } from '../../../../libraries/library-network-client/0.0.1/public';
import { asText } from '../../../../../core/platform/texts/as-text';

export const protocol: Protocol = {
  type: 'adp/network-client-udp',
  kind: 'network-client-udp',
  label: 'UDP client',
  agent: 'udp_client',
  about:
    'A UDP client holds saved requests over UDP: each a host and a port, the datagrams it sends as text or bytes, and how many datagrams it waits for, with the checks that say when what came back is valid.',
  fields: [
    {
      key: 'host',
      label: 'Host',
      form: 'line',
      needed: true,
      hint: 'dns.example.org',
      about: 'The name or the address of the computer that is called, without a port.',
    },
    {
      key: 'port',
      label: 'Port',
      form: 'number',
      needed: true,
      least: 1,
      most: 65535,
      about: 'The port that is called.',
    },
    {
      key: 'messages',
      label: 'Datagrams',
      form: 'messages',
      tab: 'Datagrams',
      about: 'The datagrams that are sent, in their order.',
    },
    {
      key: 'answers',
      label: 'Datagrams to wait for',
      form: 'number',
      tab: 'Options',
      usual: 1,
      least: 0,
      most: 1000,
      about: 'How many datagrams are waited for; 1 where it is not said, and 0 where none is answered.',
    },
    {
      key: 'timeout',
      label: 'Time to answer (s)',
      form: 'number',
      tab: 'Options',
      usual: 5,
      least: 1,
      most: 300,
      about: 'How many seconds an answer is waited for; 5 where it is not said.',
    },
  ],
  badge: () => 'UDP',
  address: request => `${asText(request.host)}:${asText(request.port)}`,
  measures: ['hex', 'text', 'json', 'schema', 'count', 'time', 'size'],
  usually: 'as many datagrams came back as it waits for',
  talks: true,
};
