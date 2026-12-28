/* What the worker of the online version gives the program in the place of Node (etalii.adp spec 105, T016, research R2): each
   answers as Node does for what the program asks of it, and `watch` hears what is written through the browser's file
   system, which is how the program learns of a change there. */
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import * as nodePath from 'node:path';
import { test } from 'node:test';
import LightningFS from '@isomorphic-git/lightning-fs';
import { browserFs } from '../../src/core/client/worker/fs';
import * as crypto from '../../src/core/client/worker/shims/crypto';
import { useFs, written } from '../../src/core/client/worker/shims/current';
import { watch } from '../../src/core/client/worker/shims/fs';
import * as fsp from '../../src/core/client/worker/shims/fs-promises';
import * as path from '../../src/core/client/worker/shims/path';
import { isIP } from '../../src/core/client/worker/shims/net';
import { inflateSync } from '../../src/core/client/worker/shims/zlib';
import { deflateSync } from 'node:zlib';
import { installLocks } from './locks';
import { insideOf } from '../support/stand-in';

installLocks();
const posix = nodePath.posix;

test('a path is joined, resolved, split and compared as Node does on POSIX', () => {
  const paths = [
    '',
    '.',
    '/',
    'a',
    '/a',
    'a/',
    '/a/b/',
    'a/./b',
    'a/../b',
    '../a',
    '/../a',
    'a//b',
    '/a/b/c.txt',
    '.hidden',
    'a/b.tar.gz',
    'a/..',
    '/a/b/../../..',
    './a/',
  ];
  for (const p of paths) {
    assert.equal(path.normalize(p), posix.normalize(p), `normalize ${p}`);
    assert.equal(path.dirname(p), posix.dirname(p), `dirname ${p}`);
    assert.equal(path.basename(p), posix.basename(p), `basename ${p}`);
    assert.equal(path.extname(p), posix.extname(p), `extname ${p}`);
    assert.equal(path.isAbsolute(p), posix.isAbsolute(p), `isAbsolute ${p}`);
  }
  for (const [a, b] of [
    ['a', 'b'],
    ['/a', 'b/c'],
    ['/a/', '../b'],
    ['', ''],
    ['a', ''],
    ['/', 'x'],
    ['a/b', '../../..'],
  ] as const) {
    assert.equal(path.join(a, b), posix.join(a, b), `join ${a} ${b}`);
  }
  for (const [a, b] of [
    ['/a', 'b'],
    ['/a', '/b'],
    ['/a/b', '..'],
    ['/x/', 'y/'],
    ['/', ''],
  ] as const) {
    assert.equal(path.resolve(a, b), posix.resolve(a, b), `resolve ${a} ${b}`);
  }
  for (const [a, b] of [
    ['/a/b', '/a/c/d'],
    ['/a', '/a'],
    ['/a/b/c', '/a'],
    ['/', '/x/y'],
  ] as const) {
    assert.equal(path.relative(a, b), posix.relative(a, b), `relative ${a} ${b}`);
  }
  assert.equal(path.basename('/a/b.txt', '.txt'), 'b');
  assert.deepEqual(path.parse('/a/b.txt'), posix.parse('/a/b.txt'));
  assert.equal(path.posix.join('a', 'b'), 'a/b');
  assert.equal(path.win32.join('a', 'b'), 'a/b');
});

test('the hashes, the keys of a password and the random bytes are Node’s', async () => {
  for (const algorithm of ['sha1', 'sha256', 'sha512']) {
    for (const data of ['', 'abc', 'Plicea ✓']) {
      assert.equal(
        crypto.createHash(algorithm).update(data).digest('hex'),
        nodeCrypto.createHash(algorithm).update(data).digest('hex'),
      );
      assert.equal(
        crypto.createHmac(algorithm, 'key').update(data).digest('base64'),
        nodeCrypto.createHmac(algorithm, 'key').update(data).digest('base64'),
      );
    }
  }
  assert.equal(
    crypto
      .createHash('sha256')
      .update(new Uint8Array([1, 2]))
      .update('x')
      .digest('hex'),
    nodeCrypto
      .createHash('sha256')
      .update(new Uint8Array([1, 2]))
      .update('x')
      .digest('hex'),
  );
  const options = { N: 1024, r: 8, p: 1, maxmem: 256 * 1024 * 8 };
  const salt = Buffer.from('salt of the account');
  const ours = await new Promise<Buffer>((done, failed) => {
    crypto.scrypt('pässword', salt, 32, options, (e, key) => {
      e ? failed(e) : done(key);
    });
  });
  assert.equal(ours.toString('hex'), nodeCrypto.scryptSync('pässword', salt, 32, options).toString('hex'));
  assert.equal(crypto.randomBytes(12).length, 12);
  assert.match(crypto.randomUUID(), /^[0-9a-f-]{36}$/);
  assert.ok(crypto.timingSafeEqual(Buffer.from('ab'), Buffer.from('ab')));
  assert.ok(!crypto.timingSafeEqual(Buffer.from('ab'), Buffer.from('ac')));
  assert.equal(isIP('127.0.0.1'), 4);
  assert.equal(isIP('::1'), 6);
  assert.equal(isIP('localhost'), 0);
  assert.equal(inflateSync(deflateSync(Buffer.from('blob 2\0hi'))).toString(), 'blob 2\0hi');
});

test('the files of node:fs/promises are the browser’s, and watch hears what is written through them', async () => {
  const fs = browserFs('shims', {
    written,
    db: new (insideOf<{ MemoryBackend: new () => unknown }>(LightningFS).MemoryBackend)(),
  });
  useFs(fs);
  const heard: string[] = [];
  const all = watch('/plicea', { recursive: true }, (event, name) => heard.push(`all ${event} ${name}`));
  const git = watch('/plicea/.git', { persistent: false }, (event, name) => heard.push(`git ${event} ${name}`));
  await fsp.mkdir('/plicea/.git/refs/heads', { recursive: true });
  await fsp.writeFile('/plicea/.git/HEAD', 'ref: refs/heads/showcase\n');
  await fsp.writeFile('/plicea/a.txt', 'one');
  await new Promise(done => setTimeout(done, 10));
  assert.ok(heard.includes('all change a.txt'), heard.join('\n'));
  assert.ok(heard.includes('git change HEAD'), heard.join('\n'));
  assert.ok(heard.includes('all change .git/HEAD'));
  heard.length = 0;
  await fsp.rm('/plicea/a.txt');
  await fsp.writeFile('/elsewhere.txt', 'x');
  await new Promise(done => setTimeout(done, 10));
  assert.deepEqual(heard, ['all rename a.txt']);
  all.close();
  git.close();
  await fsp.writeFile('/plicea/b.txt', 'two');
  await new Promise(done => setTimeout(done, 10));
  assert.deepEqual(heard, ['all rename a.txt']);

  const bytes = (await fsp.readFile('/plicea/b.txt')) as Buffer;
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(bytes.toString('utf8'), 'two');
  assert.equal(await fsp.readFile('/plicea/b.txt', 'utf8'), 'two');
  const opened = await fsp.open('/plicea/b.txt');
  const into = new Uint8Array(3);
  assert.equal((await opened.stat()).size, 3);
  assert.equal((await opened.read(into, 0, 3, 0)).bytesRead, 3);
  assert.equal(new TextDecoder().decode(into), 'two');
  await opened.close();
  await assert.rejects(fsp.open('/plicea/none.txt'), (e: unknown) => (e as { code?: string }).code === 'ENOENT');
  const names: string[] = [];
  for await (const entry of await fsp.opendir('/plicea')) {
    names.push(entry.name + (entry.isDirectory() ? '/' : ''));
  }
  assert.deepEqual(names.sort(), ['.git/', 'b.txt']);
  await fsp.access('/plicea/b.txt', fsp.constants.R_OK);
  /* with recursive, everything below, as git's branches are read (src/core/git/program/status.ts) */
  await fsp.writeFile('/plicea/.git/refs/heads/showcase', 'abc\n');
  const below = await fsp.readdir('/plicea/.git/refs', { recursive: true, withFileTypes: true });
  assert.deepEqual(
    below.map(entry => [entry.parentPath, entry.name, entry.isFile()]),
    [
      ['/plicea/.git/refs', 'heads', false],
      ['/plicea/.git/refs/heads', 'showcase', true],
    ],
  );
  assert.deepEqual(await fsp.readdir('/plicea/.git/', { recursive: true }), [
    'HEAD',
    'refs',
    'refs/heads',
    'refs/heads/showcase',
  ]);
});
