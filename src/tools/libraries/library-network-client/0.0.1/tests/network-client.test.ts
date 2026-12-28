/* The parts every network client is made of: how an answer is held to its checks, what the variables stand for, and what
   is found wrong with a document. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bytesOf, dumped, fromHex } from '../format/bytes';
import type { Exchanged } from '../format/answer';
import type { Rule } from '../document';
import type { Protocol } from '../format/protocol';
import { addRequest, copyRequest, moveRequest, setVariable } from '../format/edits';
import { findingsOf } from '../format/findings';
import { judged, valueAt } from '../format/rules';
import { filled, withoutSecrets } from '../format/variables';
import { judgingOf } from '../backend/judging';
import { bodyOf } from '../backend/sockets';
import { one } from './client-host';
import { asText } from '../../../../../core/platform/texts/as-text';
import { nth } from '../../../../../core/platform/present';

/* a protocol as small as one can be */
const protocol: Protocol = {
  type: 'adp/network-client-rest',
  kind: 'network-client-rest',
  label: 'Client',
  agent: 'client',
  about: 'A client.',
  fields: [
    { key: 'method', label: 'Method', form: 'choice', choices: [{ value: 'GET', label: 'GET' }], about: 'The method.' },
    { key: 'url', label: 'Address', form: 'line', needed: true, about: 'The address.' },
    { key: 'headers', label: 'Headers', form: 'pairs', tab: 'Headers', about: 'The headers.' },
  ],
  badge: () => 'GET',
  address: request => asText(request.url),
  measures: ['status', 'header', 'json'],
  usually: 'its status is good',
};
const own = judgingOf({ ownComputer: true, online: false, processes: true, network: true });
const shared = judgingOf({ ownComputer: false, online: false, processes: false, network: true });
const answered: Exchanged = {
  status: '200',
  good: true,
  address: 'https://example.org',
  headers: [['Content-Type', 'application/json']],
  received: [bodyOf('{"data":[{"id":7,"name":"Seven"}],"a b":true}', 'application/json')],
  took: { all: 120 },
  log: [],
};
const holds = (rule: Omit<Rule, 'id'>, judging = own): boolean =>
  nth(judged([{ id: 'x', ...rule }], answered, 'its status is good', judging), 0).ok;

test('an answer is valid where every check holds', () => {
  assert.ok(holds({ of: 'status', is: 'equals', value: '200' }));
  assert.ok(!holds({ of: 'status', is: 'equals', value: '201' }));
  assert.ok(holds({ of: 'status', is: 'below', value: '300' }));
  assert.ok(holds({ of: 'header', at: 'content-type', is: 'contains', value: 'json' }));
  assert.ok(holds({ of: 'header', at: 'x-other', is: 'missing' }));
  assert.ok(holds({ of: 'json', at: 'data[0].id', is: 'equals', value: '7' }));
  assert.ok(holds({ of: 'json', at: 'data[0].name', is: 'matches', value: '^Sev' }));
  assert.ok(!holds({ of: 'json', at: 'data[1]', is: 'exists' }));
  assert.ok(holds({ of: 'time', is: 'below', value: '500' }));
  assert.ok(holds({ of: 'size', is: 'above', value: '10' }));
  assert.ok(holds({ of: 'text', is: 'lacks', value: 'error' }));
});
test('an answer is held to a JSON schema', () => {
  const schema = (type: string): string =>
    JSON.stringify({ properties: { data: { items: { properties: { id: { type } } } } } });
  assert.ok(holds({ of: 'schema', is: 'fits', value: schema('integer') }));
  assert.ok(!holds({ of: 'schema', is: 'fits', value: schema('string') }));
});
test('without a check of its own an answer is held to what its protocol calls good', () => {
  assert.deepEqual(
    judged([], answered, 'its status is good', own).map(each => each.ok),
    [true],
  );
  assert.deepEqual(
    judged([], { ...answered, good: false }, 'its status is good', own).map(each => each.ok),
    [false],
  );
});
test('a Plicea that serves others runs no expression that can take long', () => {
  assert.ok(holds({ of: 'text', is: 'matches', value: 'Seven' }, shared));
  for (const value of ['(a+)+$', '(a|a)*$', '((a*))*b', 'a*a*a*b', '(?:x[+]y|z){2,}']) {
    assert.ok(!holds({ of: 'text', is: 'matches', value }, shared), value);
  }
});
test('a value is found by its path', () => {
  const value = { a: [{ 'b c': 1 }] };
  assert.equal(valueAt(value, 'a[0]["b c"]'), 1);
  assert.equal(valueAt(value, '$.a[0]["b c"]'), 1);
  assert.equal(valueAt(value, 'a[3].x'), undefined);
  assert.deepEqual(valueAt(value, ''), value);
});
test('a variable stands for its value, one in another too, and a secret is never told', () => {
  const doc = one(
    { url: '{{ base }}/x', headers: [{ name: 'Key', value: '{{key}}' }] },
    {
      variables: [
        { id: 'v1', name: 'base', value: 'https://{{host}}' },
        { id: 'v2', name: 'host', value: 'example.org' },
        { id: 'v3', name: 'key', secret: true },
      ],
    },
  );
  const request = filled(doc, nth(doc.requests, 0), { v3: 'hush-hush' });
  assert.equal(request.url, 'https://example.org/x');
  assert.deepEqual(request.headers, [{ name: 'Key', value: 'hush-hush' }]);
  assert.ok(!withoutSecrets('Key: hush-hush', { v3: 'hush-hush' }).includes('hush'));
  assert.throws(() => filled(doc, nth(doc.requests, 0), {}), /key/);
  assert.throws(() => filled(one({ url: '{{nothing}}' }), nth(one({ url: '{{nothing}}' }).requests, 0), {}), /nothing/);
});
test('variables that name each other are refused', () => {
  const doc = one(
    { url: '{{a}}' },
    {
      variables: [
        { id: 'v1', name: 'a', value: '{{b}}' },
        { id: 'v2', name: 'b', value: '{{a}}' },
      ],
    },
  );
  assert.throws(() => filled(doc, nth(doc.requests, 0), {}));
});
test('what is wrong with a document is found', () => {
  const said = (request: Record<string, unknown>, more = {}): string =>
    findingsOf(protocol, one(request, more))
      .map(each => each.message)
      .join('\n');
  assert.equal(said({ url: 'https://example.org' }), '');
  assert.match(said({}), /[Aa]ddress/);
  assert.match(said({ url: '{{host}}' }), /host/);
  assert.match(said({ url: 'https://x', method: 'FETCH' }), /FETCH/);
  assert.match(
    said({ url: 'https://x', checks: [{ id: 'c', of: 'status', is: 'above', value: 'many' }] }),
    /many|number/,
  );
  assert.match(
    said({ url: 'https://x', headers: [{ name: 'Authorization', value: 'Bearer abcdef0123456789' }] }),
    /secret/,
  );
});
test('requests are added, copied and moved, and a secret keeps no value in the document', () => {
  const doc = one({ url: 'https://example.org' });
  const added = addRequest(doc, 'Second', 'r');
  const copied = copyRequest(doc, 'r');
  assert.equal(doc.requests.length, 3);
  assert.notEqual(copied?.id, 'r');
  moveRequest(doc, added.id, 0);
  assert.equal(nth(doc.requests, 0).id, added.id);
  setVariable(doc, 'key', 'hush', true);
  assert.equal(JSON.stringify(doc).includes('hush'), false);
});
test('a message is written as text, hex or base64', () => {
  assert.deepEqual([...fromHex('2a 01, 0xff')], [0x2a, 1, 0xff]);
  assert.equal(new TextDecoder().decode(bytesOf({ value: 'aGk=', as: 'base64' }) as Uint8Array), 'hi');
  assert.throws(() => bytesOf({ value: '2g', as: 'hex' }));
  assert.match(dumped(new Uint8Array([0x68, 0x69, 0])), /68 69 00.*hi\./);
});
