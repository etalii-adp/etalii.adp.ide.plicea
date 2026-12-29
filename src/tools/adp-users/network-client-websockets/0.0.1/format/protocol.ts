/* What a request over a WebSocket says: the address with the subprotocols and headers it is opened with, the messages it
   sends, and how many answers it waits for. The page, the checks, the agent functions and the sharing are made of it
   (library-network-client, model/protocol.ts). */
import type { Protocol } from '../../../../libraries/library-network-client/0.0.1/public';
import { asText } from '../../../../../core/platform/texts/as-text';

export const protocol: Protocol = {
  type: 'adp/network-client-websockets',
  kind: 'network-client-websockets',
  label: 'WebSocket client',
  agent: 'websocket_client',
  about:
    'A WebSocket client holds saved requests over a WebSocket: each an address with its subprotocols and headers, the messages it sends, and how many messages it waits for, with the checks that say when what came back is valid.',
  fields: [
    {
      key: 'url',
      label: 'Address',
      form: 'line',
      needed: true,
      hint: 'wss://example.org/feed',
      about: 'The address, with wss:// or ws:// before it.',
    },
    {
      key: 'messages',
      label: 'Messages',
      form: 'messages',
      tab: 'Messages',
      about: 'The messages that are sent once it is connected, in their order.',
    },
    { key: 'headers', label: 'Headers', form: 'pairs', tab: 'Headers', about: 'The headers it is opened with.' },
    {
      key: 'protocols',
      label: 'Subprotocols',
      form: 'line',
      tab: 'Options',
      hint: 'graphql-ws, mqtt',
      about: 'The subprotocols the service may choose from, with commas between them.',
    },
    {
      key: 'answers',
      label: 'Messages to wait for',
      form: 'number',
      tab: 'Options',
      usual: 1,
      least: 0,
      most: 1000,
      about: 'How many messages are waited for before it is closed; 1 where it is not said.',
    },
    {
      key: 'timeout',
      label: 'Time to answer (s)',
      form: 'number',
      tab: 'Options',
      usual: 10,
      least: 1,
      most: 300,
      about: 'How many seconds an answer is waited for; 10 where it is not said.',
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
  badge: () => 'WS',
  address: request => asText(request.url),
  measures: ['text', 'json', 'schema', 'count', 'time', 'size', 'hex'],
  usually: 'as many messages came back as it waits for',
  talks: true,
};
