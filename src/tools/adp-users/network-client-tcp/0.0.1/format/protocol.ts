/* What a request over TCP says: the host and the port, whether TLS is spoken, what is sent as text or bytes, and how its
   answer ends, since TCP itself does not say. The page, the checks, the agent functions and the sharing are made of it
   (library-network-client, model/protocol.ts). */
import type { Protocol } from '../../../../libraries/library-network-client/0.0.1/public';
import { asText } from '../../../../../core/platform/texts/as-text';

export const protocol: Protocol = {
  type: 'adp/network-client-tcp',
  kind: 'network-client-tcp',
  label: 'TCP client',
  agent: 'tcp_client',
  about:
    'A TCP client holds saved requests over a TCP connection: each a host and a port, with or without TLS, what it sends as text or bytes, and when its answer is complete, with the checks that say when it is valid.',
  fields: [
    {
      key: 'host',
      label: 'Host',
      form: 'line',
      needed: true,
      hint: 'whois.example.org',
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
      label: 'Messages',
      form: 'messages',
      tab: 'Messages',
      about: 'What is sent once it is connected, in its order.',
    },
    {
      key: 'ending',
      label: 'After each text',
      form: 'choice',
      tab: 'Messages',
      usual: 'crlf',
      choices: [
        { value: 'crlf', label: 'Line end (CR LF)' },
        { value: 'lf', label: 'Line end (LF)' },
        { value: 'none', label: 'Nothing' },
      ],
      about:
        'What follows each message that is a text: crlf, lf or none; crlf where it is not said, as most text protocols end a line.',
    },
    {
      key: 'tls',
      label: 'TLS',
      form: 'flag',
      tab: 'Options',
      usual: false,
      about: 'Whether TLS is spoken over the connection.',
    },
    {
      key: 'quiet',
      label: 'Complete after (ms) without more',
      form: 'number',
      tab: 'Options',
      usual: 500,
      least: 10,
      most: 60000,
      about:
        'After how many milliseconds in which nothing more came the answer is complete, where the service does not close the connection itself; 500 where it is not said.',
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
  badge: request => (request.tls ? 'TLS' : 'TCP'),
  address: request => `${asText(request.host)}:${asText(request.port)}`,
  measures: ['text', 'hex', 'json', 'schema', 'time', 'size'],
  usually: 'something was answered',
  talks: true,
};
