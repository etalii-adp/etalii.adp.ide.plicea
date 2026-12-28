/* What grows at its end keeps its last line in view (follow-end.ts): whether what scrolls shows its end is what decides
   that it is followed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atEnd } from '../../src/core/client/portal/tool/kit/together/follow-end';

test('what scrolls shows its end where nothing, or a fraction of a line, is left under it', () => {
  assert.equal(atEnd({ scrollTop: 0, scrollHeight: 200, clientHeight: 200 }), true, 'what fits');
  assert.equal(atEnd({ scrollTop: 300, scrollHeight: 500, clientHeight: 200 }), true, 'scrolled to the end');
  assert.equal(atEnd({ scrollTop: 297.5, scrollHeight: 500, clientHeight: 200 }), true, 'a zoomed page');
  assert.equal(atEnd({ scrollTop: 280, scrollHeight: 500, clientHeight: 200 }), false, 'a line back');
  assert.equal(atEnd({ scrollTop: 0, scrollHeight: 500, clientHeight: 200 }), false, 'at the start');
});
