/* The program that serves a real workspace: its arguments, what it writes, how it opens the browser, and what it
   answers and refuses before it reads anything (contracts/workspace-service.md). */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { fileOf, listen, ownHost, ownOrigin, type Page } from '../../workspace/http';
import { banner, firstAddress, opener, parse, start } from '../../workspace/main';

const pages = (path: string): Page | undefined =>
  path === 'index.html' || path === 'login/index.html'
    ? { type: 'text/html; charset=utf-8', body: Buffer.from(`<p>${path}</p>`) }
    : undefined;

/* a request as a program on this computer makes it, with the Host it says it is for */
const ask = (
  port: number,
  path: string,
  headers: Record<string, string> = {},
  method = 'GET',
): Promise<{ status: number; headers: Record<string, unknown>; body: string }> =>
  new Promise((done, failed) => {
    const sent = request({ host: '127.0.0.1', port, path, method, headers }, response => {
      let body = '';
      response.on('data', (part: Buffer) => (body += part.toString()));
      response.on('end', () => done({ status: response.statusCode ?? 0, headers: response.headers, body }));
    });
    sent.on('error', failed);
    sent.end();
  });
/* how a WebSocket to an address ends: open, or the status it was refused with */
const connect = (port: number, path: string, headers: Record<string, string>): Promise<number | 'open'> =>
  new Promise(done => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    socket.on('open', () => {
      socket.close();
      done('open');
    });
    socket.on('unexpected-response', (_request, response) => done(response.statusCode ?? 0));
    socket.on('error', () => done(0));
  });

test('the arguments: a folder, a root folder, a port, and whether the browser opens', () => {
  assert.deepEqual(parse([]), { folder: '', root: '', port: 0, open: true });
  assert.deepEqual(parse(['clone', '--root', 'examples/atlas', '--port', '5000', '--no-open']), {
    folder: 'clone',
    root: 'examples/atlas',
    port: 5000,
    open: false,
  });
  for (const wrong of [['--port'], ['--port', 'eighty'], ['--port', '0'], ['--port', '70000'], ['--loud'], ['a', 'b']])
    assert.ok('error' in parse(wrong), wrong.join(' '));
  assert.ok('error' in parse(['--root', '--no-open']));
});

test('what it writes is where it is and its start code, and the browser opens on the sign-in page with the code', () => {
  const written = banner('http://127.0.0.1:4850/', 'ABCD-EFGH');
  assert.match(written, /^ADP workspace\n {2}Open {8}http:\/\/127\.0\.0\.1:4850\/\n {2}Start code {2}ABCD-EFGH /);
  assert.match(written, /Stop with Ctrl\+C\n$/);
  /* the code is after the #, which a browser sends to nobody */
  assert.equal(firstAddress('http://127.0.0.1:4850/', 'ABCD-EFGH'), 'http://127.0.0.1:4850/login/#code=ABCD-EFGH');
  /* no shell is in between on any system, so nothing in an address is run */
  const address = 'http://127.0.0.1:4850/login/#code=ABCD-EFGH';
  assert.deepEqual(opener('win32', address), { command: 'rundll32', args: ['url.dll,FileProtocolHandler', address] });
  assert.deepEqual(opener('darwin', address), { command: 'open', args: [address] });
  assert.deepEqual(opener('linux', address), { command: 'xdg-open', args: [address] });
});

test('a host and an origin are its own only when they name its address and its port', () => {
  assert.ok(ownHost('127.0.0.1:4850', 4850));
  assert.ok(ownHost('localhost:4850', 4850));
  for (const other of [undefined, '', '127.0.0.1', '127.0.0.1:4851', 'example.com:4850', '127.0.0.1.example.com:4850'])
    assert.ok(!ownHost(other, 4850), String(other));
  assert.ok(ownOrigin('http://127.0.0.1:4850', '127.0.0.1:4850', 4850));
  assert.ok(ownOrigin('http://localhost:4850', 'localhost:4850', 4850));
  for (const other of [undefined, 'null', 'http://example.com', 'https://127.0.0.1:4850', 'http://127.0.0.1:4851'])
    assert.ok(!ownOrigin(other, '127.0.0.1:4850', 4850), String(other));
  /* a page of one name of the computer is not let in under the other */
  assert.ok(!ownOrigin('http://localhost:4850', '127.0.0.1:4850', 4850));
});

test('the file an address asks for is one of the pages, and a folder is its index', () => {
  assert.equal(fileOf('/'), 'index.html');
  assert.equal(fileOf('/login/'), 'login/index.html');
  assert.equal(fileOf('/ide/main.js?x=1'), 'ide/main.js');
  assert.equal(fileOf('/%E0%A4%A'), null);
});

test('it serves its pages to its own address, and refuses another host, another method and what is not a page', async () => {
  const served: string[] = [];
  const listening = await listen({ pages, attach: () => served.push('connection') });
  try {
    const { port } = listening;
    const own = { Host: `127.0.0.1:${port}` };
    const start = await ask(port, '/', own);
    assert.equal(start.status, 200);
    assert.equal(start.body, '<p>index.html</p>');
    /* no other site may frame a page */
    assert.equal(start.headers['x-frame-options'], 'DENY');
    assert.equal(start.headers['content-security-policy'], "frame-ancestors 'none'");
    assert.equal((await ask(port, '/login/', { Host: `localhost:${port}` })).body, '<p>login/index.html</p>');
    /* a name that was pointed at this computer */
    assert.equal((await ask(port, '/', { Host: `evil.example:${port}` })).status, 403);
    assert.equal((await ask(port, '/', { Host: '127.0.0.1' })).status, 403);
    assert.equal((await ask(port, '/', own, 'POST')).status, 405);
    for (const path of ['/nothing', '/../package.json', '/..%2f..%2fpackage.json', '/login/../../x'])
      assert.equal((await ask(port, path, own)).status, 404, path);

    /* the storage: a WebSocket of its own page, and of nothing else */
    const page = { Host: `127.0.0.1:${port}`, Origin: `http://127.0.0.1:${port}` };
    assert.equal(await connect(port, '/storage', page), 'open');
    assert.deepEqual(served, ['connection']);
    assert.equal(await connect(port, '/storage', { ...page, Origin: 'http://evil.example' }), 403);
    assert.equal(await connect(port, '/storage', { ...page, Origin: 'null' }), 403);
    assert.equal(await connect(port, '/storage', { Host: `evil.example:${port}`, Origin: page.Origin }), 403);
    assert.equal(await connect(port, '/elsewhere', page), 404);
    assert.deepEqual(served, ['connection']);
  } finally {
    await listening.close();
  }
});

test('it listens on the computer itself, on the next free port where the usual one is taken', async () => {
  const first = await listen({ pages, attach: () => undefined });
  const second = await listen({ pages, attach: () => undefined });
  try {
    assert.match(first.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.ok(second.port > first.port);
    /* a port that is asked for and taken is not swapped for another */
    await assert.rejects(listen({ port: first.port, pages, attach: () => undefined }), /is in use/);
  } finally {
    await first.close();
    await second.close();
  }
});

test('started, it says where it is and opens the browser there, and what cannot be started says why', async () => {
  const home = await mkdtemp(join(tmpdir(), 'adp-program-'));
  const said: string[] = [];
  const opened: string[] = [];
  const started = await start([home], pages, text => said.push(text), {
    folders: { data: join(home, 'data'), settings: join(home, 'settings') },
    open: address => opened.push(address),
  });
  assert.ok(started);
  try {
    assert.deepEqual(said, [banner(started.url, started.startCode)]);
    assert.deepEqual(opened, [`${started.url}login/#code=${started.startCode}`]);
    assert.match(started.startCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  } finally {
    await started.close();
  }
  /* what cannot be started says why, and starts nothing */
  said.length = 0;
  assert.equal(await start(['--loud'], pages, text => said.push(text)), null);
  assert.match(said[0], /--loud is not an argument of the program\.\nUsage: /);
  said.length = 0;
  assert.equal(await start([join(home, 'not-there')], pages, text => said.push(text)), null);
  assert.match(said[0], /not-there is not a folder on this computer/);
});
