/* What the desktop app takes out of a website's answer so that a website bookmark shows it (src/desktop/framing.mjs):
   X-Frame-Options and the frame-ancestors of its policy, of the first load of a frame of the app's window whose parent
   is a page of the program, and nothing else. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error a CommonJS module of the desktop app, without types
import { isBookmarkFrame, unframed, withoutFrameAncestors } from '../../src/desktop/framing.mjs';

const window = { webContents: { id: 7 } };
const frame = (url: string, parent?: string, more: Record<string, unknown> = {}) => ({
  resourceType: 'subFrame',
  webContentsId: 7,
  url,
  frame: { url, parent: parent === undefined ? null : { url: parent } },
  ...more,
});

test('only X-Frame-Options and frame-ancestors are taken out, every other header and directive kept', () => {
  assert.equal(
    withoutFrameAncestors("default-src 'none'; frame-ancestors 'none'; img-src *"),
    "default-src 'none'; img-src *",
  );
  assert.equal(withoutFrameAncestors("frame-ancestors 'self'"), '');
  const headers = {
    'X-Frame-Options': ['deny'],
    'Content-Security-Policy': ["default-src 'none'; frame-ancestors 'none'"],
    'Set-Cookie': ['a=b'],
  };
  assert.deepEqual(unframed(headers), {
    'Content-Security-Policy': ["default-src 'none'"],
    'Set-Cookie': ['a=b'],
  });
  assert.deepEqual(unframed({ 'content-security-policy': ["frame-ancestors 'none'"] }), {});
  /* an answer with neither is passed on untouched */
  assert.equal(
    unframed({ 'Content-Security-Policy': ["default-src 'self'"], 'Content-Type': ['text/html'] }),
    undefined,
  );
});

test('the rules are taken out only of an https frame of the window whose parent is a page of the program', () => {
  assert.equal(isBookmarkFrame(frame('https://github.com/a', 'http://127.0.0.1:4850/'), window), true);
  assert.equal(isBookmarkFrame(frame('https://github.com/a', 'http://localhost:4850/ide/'), window), true);
  /* a frame a website makes inside itself keeps the rules it is sent */
  assert.equal(isBookmarkFrame(frame('https://ads.example/x', 'https://github.com/a'), window), false);
  /* a top-level page, a script, another window, plain http and a frame whose parent is gone */
  assert.equal(isBookmarkFrame(frame('https://github.com/a', undefined, { resourceType: 'mainFrame' }), window), false);
  assert.equal(
    isBookmarkFrame(frame('https://github.com/a', 'http://127.0.0.1:1/', { resourceType: 'script' }), window),
    false,
  );
  assert.equal(
    isBookmarkFrame(frame('https://github.com/a', 'http://127.0.0.1:1/', { webContentsId: 8 }), window),
    false,
  );
  assert.equal(isBookmarkFrame(frame('http://example.org/', 'http://127.0.0.1:1/'), window), false);
  assert.equal(isBookmarkFrame(frame('https://github.com/a'), window), false);
  assert.equal(isBookmarkFrame(frame('https://github.com/a', 'http://127.0.0.1:1/'), null), false);
});
