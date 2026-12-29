/* What a request to a REST API says: its method and address, its parameters, headers and cookies, who asks, and its
   body, with what holds for sending it. The page, the checks, the agent functions and the sharing are made of it
   (library-network-client, model/protocol.ts). */
import type { Protocol } from '../../../../libraries/library-network-client/0.0.1/public';
import { asText } from '../../../../../core/platform/texts/as-text';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const BODY = { key: 'send', is: ['json', 'text', 'xml'] } as const;

export const protocol: Protocol = {
  type: 'adp/network-client-rest',
  kind: 'network-client-rest',
  label: 'REST API client',
  agent: 'rest_client',
  about:
    'A REST API client holds saved requests to REST APIs: each a method and an address with its parameters, headers, cookies, authorization and body, and the checks that say when its answer is valid.',
  fields: [
    {
      key: 'method',
      label: 'Method',
      form: 'choice',
      choices: METHODS.map(value => ({ value, label: value })),
      usual: 'GET',
      about: 'The HTTP method; GET where it is not said.',
    },
    {
      key: 'url',
      label: 'Address',
      form: 'line',
      needed: true,
      hint: 'https://api.example.org/things',
      about: 'The address, with https:// or http:// before it. Parameters can stand in it, or in params.',
    },
    {
      key: 'params',
      label: 'Params',
      form: 'pairs',
      tab: 'Params',
      about: 'The parameters after the ? of the address, which are encoded as an address needs.',
    },
    { key: 'headers', label: 'Headers', form: 'pairs', tab: 'Headers', about: 'The headers that are sent.' },
    { key: 'cookies', label: 'Cookies', form: 'pairs', tab: 'Cookies', about: 'The cookies that are sent.' },
    {
      key: 'auth',
      label: 'Authorization',
      form: 'choice',
      tab: 'Authorization',
      usual: 'none',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'basic', label: 'User name and password' },
        { value: 'bearer', label: 'Bearer token' },
        { value: 'key', label: 'API key' },
      ],
      about:
        'How the request says who asks: none, basic (user, password), bearer (token), or key (keyname, token, keyin).',
    },
    {
      key: 'user',
      label: 'User name',
      form: 'line',
      tab: 'Authorization',
      when: { key: 'auth', is: ['basic'] },
      about: 'The user name, where auth is basic.',
    },
    {
      key: 'password',
      label: 'Password',
      form: 'line',
      tab: 'Authorization',
      when: { key: 'auth', is: ['basic'] },
      secret: true,
      hint: '{{password}}',
      about: 'The password, where auth is basic. Name a secret variable, as {{password}}, and never write one here.',
    },
    {
      key: 'keyname',
      label: 'Name of the key',
      form: 'line',
      tab: 'Authorization',
      when: { key: 'auth', is: ['key'] },
      usual: 'X-API-Key',
      about: 'The header or parameter the key is sent as, where auth is key; X-API-Key where it is not said.',
    },
    {
      key: 'token',
      label: 'Token or key',
      form: 'line',
      tab: 'Authorization',
      when: { key: 'auth', is: ['bearer', 'key'] },
      secret: true,
      hint: '{{token}}',
      about:
        'The token or key, where auth is bearer or key. Name a secret variable, as {{token}}, and never write one here.',
    },
    {
      key: 'keyin',
      label: 'Sent in',
      form: 'choice',
      tab: 'Authorization',
      when: { key: 'auth', is: ['key'] },
      usual: 'header',
      choices: [
        { value: 'header', label: 'A header' },
        { value: 'param', label: 'A parameter of the address' },
      ],
      about: 'Whether the key is sent as a header or as a parameter of the address, where auth is key.',
    },
    {
      key: 'send',
      label: 'Body is',
      form: 'choice',
      tab: 'Body',
      usual: 'none',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'json', label: 'JSON' },
        { value: 'text', label: 'Text' },
        { value: 'xml', label: 'XML' },
        { value: 'form', label: 'Form' },
        { value: 'multipart', label: 'Multipart form' },
      ],
      about:
        'What the body is, which says its Content-Type unless a header does: none, json, text or xml (body), form or multipart (form).',
    },
    {
      key: 'body',
      label: 'Text',
      form: 'text',
      tab: 'Body',
      when: BODY,
      hint: '{ "name": "value" }',
      about: 'The body as it is sent, where send is json, text or xml.',
    },
    {
      key: 'form',
      label: 'Fields',
      form: 'pairs',
      tab: 'Body',
      when: { key: 'send', is: ['form', 'multipart'] },
      about: 'The fields of the form, where send is form or multipart.',
    },
    {
      key: 'timeout',
      label: 'Time to answer (s)',
      form: 'number',
      tab: 'Options',
      usual: 30,
      least: 1,
      most: 300,
      about: 'How many seconds an answer is waited for; 30 where it is not said.',
    },
    {
      key: 'follow',
      label: 'Follow redirects',
      form: 'flag',
      tab: 'Options',
      usual: true,
      about: 'Whether an answer that leads elsewhere is followed; true where it is not said.',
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
  badge: request =>
    ({ DELETE: 'DEL', OPTIONS: 'OPT', PATCH: 'PTCH' })[String(request.method)] ?? asText(request.method, 'GET'),
  address: request => asText(request.url),
  measures: ['status', 'header', 'json', 'schema', 'text', 'time', 'size'],
  usually: 'its status is from 200 to 399',
};
