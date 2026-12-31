/* The address of a web page in a text cell: the cell leads to it where the whole text is one, and to nothing else. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressOf } from '../client/parts';

test('a text cell leads to a page where all it holds is the address of one', () => {
  assert.equal(addressOf('https://example.org/a?b=c#d'), 'https://example.org/a?b=c#d');
  assert.equal(addressOf(' http://example.org '), 'http://example.org');
  for (const text of [
    '',
    'example.org',
    'see https://example.org',
    'https://example.org and more',
    'https://',
    'javascript:alert(1)',
    'file:///etc/hosts',
  ]) {
    assert.equal(addressOf(text), undefined, text);
  }
});
