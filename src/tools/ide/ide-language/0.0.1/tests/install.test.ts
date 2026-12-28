/* Downloading and installing a program (install.ts, unpack.ts, etalii.adp spec 126 contracts/installable.md), against
   a file server of the test on the loopback and the folder of programs the service writes (tool-programs.ts): a good
   archive of each kind ends as its folder with the program in it; a wrong SHA-256, an address that refuses, a size
   that is another, a cancelled download and an archive with an entry that leaves the folder or a link each leave
   nothing behind and are refused with a sentence; how far it is, is told; and Remove takes the folder away. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import pako from 'pako';
import { ToolFetchable, type ToolFetching, type ToolFoundHost } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo } from '../../../../../core/platform/service/tool-service';
import { programOf, putProgram, removeProgram } from '../../../../../core/service/workspace/tools/tool-programs';
import { installed, installOffer, unpacked, type Installable, type InstallFile, type Unpack } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';
import { present } from '../../../../../core/platform/present';

/* ---- archives made by the test ---------------------------------------------------------------------------------- */

interface Entry {
  readonly path: string;
  readonly text: string;
  readonly mode?: number;
  /* the type of a tar entry, or true for a symbolic link in a zip */
  readonly link?: boolean;
}
const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

function tar(entries: readonly Entry[]): Uint8Array {
  const blocks: Uint8Array[] = [];
  for (const entry of entries) {
    const body = bytesOf(entry.link ? '' : entry.text);
    const header = new Uint8Array(512);
    const put = (text: string, at: number): void => {
      header.set(bytesOf(text), at);
    };
    put(entry.path, 0);
    put((entry.mode ?? 0o644).toString(8).padStart(7, '0'), 100);
    put(body.length.toString(8).padStart(11, '0'), 124);
    put(entry.link ? '2' : '0', 156);
    if (entry.link) {
      put(entry.text, 157);
    }
    put('ustar', 257);
    const padded = new Uint8Array(Math.ceil(body.length / 512) * 512);
    padded.set(body);
    blocks.push(header, padded);
  }
  blocks.push(new Uint8Array(1024));
  return Buffer.concat(blocks);
}

function zip(entries: readonly Entry[], deflate = true): Uint8Array {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.path);
    const body = Buffer.from(entry.text);
    const packed = deflate ? Buffer.from(pako.deflateRaw(body)) : body;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(name.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(3 << 8, 4);
    head.writeUInt16LE(deflate ? 8 : 0, 10);
    head.writeUInt32LE(packed.length, 20);
    head.writeUInt32LE(body.length, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE((((entry.link ? 0o120000 : 0o100000) | (entry.mode ?? 0o644)) << 16) >>> 0, 38);
    head.writeUInt32LE(at, 42);
    locals.push(local, name, packed);
    central.push(head, name);
    at += 30 + name.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, directory, end]);
}

const GOOD: readonly Entry[] = [
  { path: 'sample/bin/sample', text: '#!/bin/sh\necho sample 1.2.3\n', mode: 0o755 },
  { path: 'sample/LICENSE', text: 'A licence.' },
];
const ARCHIVES: Readonly<Record<string, Uint8Array>> = {
  'good.zip': zip(GOOD),
  'stored.nupkg': zip(GOOD, false),
  'good.tar.gz': pako.gzip(tar(GOOD)),
  'good.tgz': pako.gzip(tar(GOOD)),
  'good.gz': pako.gzip(bytesOf('#!/bin/sh\necho sample 1.2.3\n')),
  'leaves.zip': zip([...GOOD, { path: '../outside', text: 'x' }]),
  'leaves.tar.gz': pako.gzip(tar([...GOOD, { path: 'sample/../../outside', text: 'x' }])),
  'absolute.tar.gz': pako.gzip(tar([...GOOD, { path: '/etc/outside', text: 'x' }])),
  'link.tar.gz': pako.gzip(tar([...GOOD, { path: 'sample/link', text: '/etc/passwd', link: true }])),
  'link.zip': zip([...GOOD, { path: 'sample/link', text: '/etc/passwd', link: true }]),
  'none.zip': zip([{ path: 'sample/LICENSE', text: 'A licence.' }]),
  'broken.zip': bytesOf('this is no archive at all'),
  'slow.zip': zip(GOOD),
};
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/* ---- the file server, and what a tool is handed ----------------------------------------------------------------- */

let server: Server;
let port = 0;
let programs = '';
before(async () => {
  server = createServer((request, response) => {
    const name = (request.url ?? '').slice(1);
    const bytes = ARCHIVES[name];
    if (!bytes) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-length': bytes.length });
    if (name === 'slow.zip') {
      /* half now, and the rest never: the test cancels it */
      response.write(bytes.subarray(0, Math.floor(bytes.length / 2)));
      return;
    }
    response.end(bytes);
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
  programs = await mkdtemp(join(tmpdir(), 'plicea-programs-'));
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await rm(programs, { recursive: true, force: true });
});

/* the publisher's host is the server of the test */
const io = standIn<ToolCallIo>({
  ask: (address: string, init?: RequestInit) =>
    address.startsWith('https://files.test/')
      ? fetch(address.replace('https://files.test/', `http://127.0.0.1:${port}/`), init)
      : Promise.reject(new Error(`${new URL(address).host} is no host the tool declares.`)),
});

const fileOf = (name: string, unpack: Unpack, more: Partial<InstallFile> = {}): InstallFile => ({
  address: `https://files.test/${name}`,
  bytes: ARCHIVES[name]?.length ?? 10,
  sha256: ARCHIVES[name] ? sha(ARCHIVES[name]) : '00',
  unpack,
  program: unpack === 'gz' ? 'sample' : 'sample/bin/sample',
  ...more,
});
const installableOf = (name: string, file?: InstallFile): Installable => ({
  name,
  publisher: 'Sample Works',
  version: '1.2.3',
  licence: 'MIT',
  from: 'https://sample.test/install',
  systems: file ? { 'linux-x64': file } : {},
});
const tellingOf = (signal = new AbortController().signal) => {
  const told: Array<[number, number]> = [];
  const telling: ToolFetching = {
    signal,
    progress: (done, of) => void told.push([done, of]),
    put: (folder, files) => putProgram(programs, folder, files),
  };
  return { told, telling };
};
const left = (): string[] => readdirSync(programs).sort();

test('a good archive of each kind ends as its folder, with the program in it', async () => {
  for (const [name, unpack] of [
    ['good.zip', 'zip'],
    ['stored.nupkg', 'nupkg'],
    ['good.tar.gz', 'tar.gz'],
    ['good.tgz', 'tgz'],
    ['good.gz', 'gz'],
  ] as const) {
    const installable = installableOf(`sample-${unpack.replace('.', '')}`, fileOf(name, unpack));
    const { told, telling } = tellingOf();
    const program = await installed(io, installable, fileOf(name, unpack), programs, telling);
    const folder = join(programs, `sample-${unpack.replace('.', '')}-1.2.3`);
    assert.equal(program, join(folder, ...(unpack === 'gz' ? ['sample'] : ['sample', 'bin', 'sample'])), name);
    assert.equal(readFileSync(program, 'utf8'), '#!/bin/sh\necho sample 1.2.3\n', name);
    if (process.platform !== 'win32') {
      assert.ok(statSync(program).mode & 0o100, `${name}: the program can be run`);
    }
    if (unpack !== 'gz') {
      assert.equal(readFileSync(join(folder, 'sample', 'LICENSE'), 'utf8'), 'A licence.', name);
    }
    /* how far it is was told, from nothing to all of it */
    assert.deepEqual(told[0], [0, ARCHIVES[name]?.length], name);
    assert.deepEqual(told.at(-1), [ARCHIVES[name]?.length, ARCHIVES[name]?.length], name);
    assert.equal(programOf(programs, program), folder);
  }
  assert.ok(
    left().every(name => !name.startsWith('.')),
    'no temporary name is left',
  );
});

test('what fails leaves nothing behind, and is refused with a sentence', async () => {
  const before = left();
  const refused = async (name: string, unpack: Unpack, more: Partial<InstallFile>, why: RegExp): Promise<void> => {
    const file = fileOf(name, unpack, more);
    await assert.rejects(installed(io, installableOf('failing', file), file, programs, tellingOf().telling), why, name);
    assert.deepEqual(left(), before, `${name} left something behind`);
  };
  await refused(
    'good.zip',
    'zip',
    { sha256: 'ab'.repeat(32) },
    /not the file its publisher made.*Nothing was installed/,
  );
  await refused('missing.zip', 'zip', {}, /could not be downloaded: files\.test answered 404/);
  await refused('good.zip', 'zip', { bytes: 10 }, /larger than its publisher said/);
  await refused('good.zip', 'zip', { bytes: 100_000 }, /ended after \d+ of 100000 bytes/);
  await refused('good.zip', 'zip', { address: 'http://files.test/good.zip' }, /no https address/);
  await refused('good.zip', 'zip', { address: 'https://elsewhere.test/good.zip' }, /no host the tool declares/);
  await refused('leaves.zip', 'zip', {}, /"\.\.\/outside", which is no file inside its folder/);
  await refused('leaves.tar.gz', 'tar.gz', {}, /no file inside its folder/);
  await refused('absolute.tar.gz', 'tar.gz', {}, /no file inside its folder/);
  await refused('link.tar.gz', 'tar.gz', {}, /is a link or a device and no file/);
  await refused('link.zip', 'zip', {}, /is a link and no file/);
  await refused('none.zip', 'zip', {}, /holds no sample\/bin\/sample/);
  await refused('broken.zip', 'zip', {}, /no \.zip file/);
  await refused('good.zip', 'tar.gz', {}, /could not be unpacked|incorrect header/);
  assert.equal(existsSync(join(programs, '..', 'outside')), false);
});

test('a download the person cancels is refused as cancelled, and leaves nothing', async () => {
  const before = left();
  const ending = new AbortController();
  const { told, telling } = tellingOf(ending.signal);
  const file = fileOf('slow.zip', 'zip');
  const running = installed(io, installableOf('slow', file), file, programs, telling);
  for (let tries = 0; told.length < 2 && tries < 300; tries++) {
    await new Promise(done => setTimeout(done, 10));
  }
  assert.ok(told.length >= 2, 'some of it came');
  ending.abort();
  await assert.rejects(running, /The download of slow was cancelled\./);
  assert.deepEqual(left(), before);
});

test('the folder of programs takes plain names alone, and Remove takes a program away', async () => {
  const file = { path: 'bin/x', bytes: bytesOf('x') };
  await assert.rejects(putProgram(programs, '../out', [file]), /no name of a folder/);
  await assert.rejects(putProgram(programs, 'fine', [{ ...file, path: '../x' }]), /no path inside/);
  await assert.rejects(putProgram(programs, 'fine', [{ ...file, path: 'a\\b' }]), /no path inside/);
  assert.equal(existsSync(join(programs, 'fine')), false);
  const folder = await putProgram(programs, 'fine', [file]);
  assert.equal(await removeProgram(programs, join(folder, 'bin', 'x')), true);
  assert.equal(existsSync(folder), false);
  /* a path that is in no program of the folder is taken away by nobody */
  assert.equal(await removeProgram(programs, join(programs, '..', 'elsewhere', 'x')), false);
  assert.equal(await removeProgram(programs, '/usr/bin/env'), false);
  assert.equal(await removeProgram(programs, programs), false);
  assert.equal(existsSync(programs), true);
});

test('what is offered names the program, its publisher, version, licence and size; a system without a file is told where to get it', () => {
  const tool = { named: { label: 'Sample' } };
  const host = (platform: string, network = true): ToolFoundHost =>
    standIn<ToolFoundHost>({
      offered: { ownComputer: true, online: false, processes: true, network },
      system: { platform, arch: 'x64', programs },
      io: () => io,
    });
  const installable = installableOf('sample', fileOf('good.zip', 'zip', { bytes: 17_705_492 }));
  const offer = installOffer('sample is not on the PATH.', installable, tool, host('linux'));
  assert.ok(offer instanceof ToolFetchable);
  assert.equal(offer.fetch.label, 'Download and install');
  assert.equal(
    offer.message,
    'sample is not on the PATH. Plicea can download sample 1.2.3 by Sample Works (MIT, 17 MB) from files.test and install it for Plicea alone.',
  );
  const unchecked = installOffer(
    'It is missing.',
    installableOf('sample', fileOf('good.zip', 'zip', { sha256: undefined })),
    tool,
    host('linux'),
  );
  assert.match(unchecked.message, /its publisher gives no checksum/);
  for (const none of [host('darwin'), host('linux', false)]) {
    const told = installOffer('sample is not on the PATH.', installable, tool, none);
    assert.equal(told instanceof ToolFetchable, false);
    assert.equal(
      told.message,
      'sample is not on the PATH. sample 1.2.3 by Sample Works is found at https://sample.test/install: install it, and name its program or its folder here.',
    );
  }
});

test('an archive is read as what it holds', () => {
  const files = unpacked(present(ARCHIVES['good.tar.gz'], "ARCHIVES['good.tar.gz']"), 'tar.gz', 'sample/bin/sample');
  assert.deepEqual(
    files.map(file => [file.path, !!file.runs]),
    [
      ['sample/bin/sample', true],
      ['sample/LICENSE', false],
    ],
  );
  /* the program is one the system runs, whatever the archive says of it */
  const plain = unpacked(zip([{ path: 'p.exe', text: 'MZ' }]), 'zip', 'p.exe');
  assert.equal(plain[0]?.runs, true);
});

test('a download whose publisher states a SHA-512 and no size is held to that, and to the most it may be', async () => {
  const bytes = present(ARCHIVES['good.tar.gz'], "ARCHIVES['good.tar.gz']");
  const sha512 = createHash('sha512').update(bytes).digest('hex');
  const unsized = (more: Partial<InstallFile>): InstallFile => {
    const { bytes: _stated, sha256: _sum, ...file } = fileOf('good.tar.gz', 'tar.gz');
    return { ...file, ...more };
  };
  const good = unsized({ sha512: sha512.toUpperCase(), most: bytes.length });
  const { told, telling } = tellingOf();
  const program = await installed(io, installableOf('sample-512', good), good, programs, telling);
  assert.equal(readFileSync(program, 'utf8'), '#!/bin/sh\necho sample 1.2.3\n');
  assert.deepEqual(told.at(-1), [bytes.length, bytes.length]);

  const wrong = unsized({ sha512: '00', most: bytes.length });
  await assert.rejects(
    installed(io, installableOf('wrong-512', wrong), wrong, programs, tellingOf().telling),
    /is not the file its publisher made: its SHA-512 is [0-9a-f]{128}, and 00 was expected\. Nothing was installed\.$/,
  );
  const large = unsized({ sha512, most: bytes.length - 1 });
  await assert.rejects(
    installed(io, installableOf('large-512', large), large, programs, tellingOf().telling),
    /could not be downloaded: The download is larger than 1 KB, the most it may be\./,
  );
  assert.deepEqual(
    left().filter(name => /wrong-512|large-512/.test(name)),
    [],
  );
});
