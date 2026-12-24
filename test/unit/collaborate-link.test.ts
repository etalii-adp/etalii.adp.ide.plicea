/* The link of a collaboration (spec 102, research R4; FR-021): what is after # alone is secret, and a link of another
   form or version is refused as such. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkOf, linkTo, randomCode } from '../../src/core/storage/collaborate/link';

const PAGE = 'https://etalii.net/adp/experiment/hosting/collaborate/';

test('a code is 128 random bits, never the same twice', () => {
  const codes = new Set(Array.from({ length: 1000 }, randomCode));
  assert.equal(codes.size, 1000);
  for (const code of codes) {
    assert.match(code, /^[A-Za-z0-9_-]{22}$/);
  }
});

test('a link holds its parts after # alone, and is read back', () => {
  const parts = { room: randomCode(), link: randomCode(), host: 'k' + randomCode() };
  const link = linkTo(PAGE, parts);
  const url = new URL(link);
  assert.equal(url.origin + url.pathname, PAGE);
  assert.equal(url.search, '');
  assert.deepEqual(linkOf(url.hash), parts);
});

test('a link of another version, or of another form, is refused as such', () => {
  const [room, link] = [randomCode(), randomCode()];
  assert.deepEqual(linkOf(`#v2.${room}.${link}.key0123456789abcdef`), { wrong: 'version' });
  assert.deepEqual(linkOf(`#v1.${room}.${link}`), { wrong: 'form' });
  assert.deepEqual(linkOf(`#v1.${room}.short.key0123456789abcdef`), { wrong: 'form' });
  assert.deepEqual(linkOf(''), { wrong: 'form' });
  assert.deepEqual(linkOf(`#v1.${room}.${link}.key with space`), { wrong: 'form' });
});
