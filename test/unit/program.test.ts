/* The program that serves a real workspace: its arguments, what it writes, how it opens the browser, and what it
   answers and refuses before it reads anything (contracts/workspace-service.md). */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { request } from 'node:http';
import { createHmac } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gitTraceSet } from '../../src/core/environment';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import {
  deploymentOf,
  ON_THIS_COMPUTER,
  reachable,
  turnFor,
  TURN_HOURS,
} from '../../src/core/service/workspace/deployment';
import {
  CONTENT_SECURITY_POLICY,
  FRAMED_POLICY,
  GUEST_POLICY,
  fileOf,
  listen,
  HEALTH_PATH,
  ownHost,
  ownOrigin,
  type Page,
} from '../../src/service/http';
import { banner, parse } from '../../src/service/parse';
import { firstAddress, opener, portalsOf, setUpAddress, setUpBanner, start } from '../../src/service/main';
import { setUpIn } from './set-up';
import { startedOn } from '../../src/core/service/workspace/stores/projects';
import { adp, commit, tempFolder, write } from './on-disk';
import { account, program } from './program';

const PAGES = [
  'index.html',
  'login/index.html',
  'tools/pages/a-tool/a-page.html',
  'collaborate/index.html',
  'worker/main.js',
  'tools/packages/checks.js',
];
const pages = (path: string): Page | undefined =>
  PAGES.includes(path) ? { type: 'text/html; charset=utf-8', body: Buffer.from(`<p>${path}</p>`) } : undefined;

/* a request as a program on this computer makes it, with the Host it says it is for */
const ask = (
  port: number,
  path: string,
  headers: Record<string, string> = {},
  method = 'GET',
): Promise<{ status: number; headers: Record<string, unknown>; body: string }> =>
  new Promise((done, failed) => {
    /* a connection of its own for every request: one that is kept would be asked again after its listener closed,
       where the next listener got the same port */
    const sent = request({ host: '127.0.0.1', port, path, method, headers, agent: false }, response => {
      let body = '';
      response.on('data', (part: Buffer) => (body += part.toString()));
      response.on('end', () => {
        done({ status: response.statusCode ?? 0, headers: response.headers, body });
      });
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
    socket.on('unexpected-response', (_request, response) => {
      done(response.statusCode ?? 0);
    });
    socket.on('error', () => {
      done(0);
    });
  });

test('the arguments: a folder, a root folder, a port, and whether the browser opens', () => {
  assert.deepEqual(parse([]), { folder: '', root: '', port: 0, adminPort: 0, adminOnUserPort: false, open: true });
  assert.deepEqual(parse(['clone', '--root', 'examples/atlas', '--port', '5000', '--no-open']), {
    folder: 'clone',
    root: 'examples/atlas',
    port: 5000,
    adminPort: 0,
    adminOnUserPort: false,
    open: false,
  });
  /* the administration portal on a port of its own, which is another than the user portal's (spec 101, FR-003) */
  assert.deepEqual(parse(['--port', '5000', '--admin-port', '5001']), {
    folder: '',
    root: '',
    port: 5000,
    adminPort: 5001,
    adminOnUserPort: false,
    open: true,
  });
  /* or on the user portal's, and so of its origin, where that is asked for by name */
  assert.equal((parse(['--admin-on-user-port']) as { adminOnUserPort: boolean }).adminOnUserPort, true);
  assert.ok('error' in parse(['--admin-on-user-port', '--admin-port', '5001']));
  assert.ok('error' in parse(['--port', '5000', '--admin-port', '5000']));
  assert.ok('error' in parse(['--admin-port', 'eighty']));
  for (const wrong of [
    ['--port'],
    ['--port', 'eighty'],
    ['--port', '0'],
    ['--port', '70000'],
    ['--loud'],
    ['a', 'b'],
  ]) {
    assert.ok('error' in parse(wrong), wrong.join(' '));
  }
  assert.ok('error' in parse(['--root', '--no-open']));
});

test('what it writes is where it is and its start code, and the browser opens on the sign-in page with the code', () => {
  const written = banner('http://127.0.0.1:4850/', 'ABCD-EFGH');
  assert.match(
    written,
    /^Plicea workspace\n {2}Open {8}http:\/\/127\.0\.0\.1:4850\/\n {2}Admin {7}http:\/\/127\.0\.0\.1:4850\/admin\/\n {2}Start code {2}ABCD-EFGH /,
  );
  /* the administration portal on a port of its own is said where it is */
  assert.match(
    banner('http://127.0.0.1:4850/', 'ABCD-EFGH', '', 'http://127.0.0.1:4851/admin/'),
    /Admin {7}http:\/\/127\.0\.0\.1:4851\/admin\/\n/,
  );
  /* not set up, it says where it is set up and that the user portal waits, and the browser opens the set-up */
  const waiting = setUpBanner('http://127.0.0.1:4850/admin/', 'ABCD-EFGH');
  assert.match(
    waiting,
    /^Plicea workspace\n {2}Set up {6}http:\/\/127\.0\.0\.1:4850\/admin\/\n {2}Start code {2}ABCD-EFGH /,
  );
  assert.match(waiting, /The user portal opens once the administration portal is set up\.\n {2}Stop with Ctrl\+C\n$/);
  assert.doesNotMatch(waiting, /Open|Project/);
  assert.match(
    setUpBanner('http://127.0.0.1:4850/admin/', 'ABCD-EFGH', 'C:\\git\\shop · main'),
    /\n {2}Set up .*\n {2}Project {5}C:\\git\\shop · main\n {2}Start code/,
  );
  /* where the user portal will be, on another port, is said beside it */
  assert.match(
    setUpBanner('http://127.0.0.1:4851/admin/', 'ABCD-EFGH', '', 'http://127.0.0.1:4850/'),
    /\n {2}Set up {6}http:\/\/127\.0\.0\.1:4851\/admin\/\n {2}Users {7}http:\/\/127\.0\.0\.1:4850\/\n {2}Start code/,
  );
  assert.equal(
    setUpAddress('http://127.0.0.1:4850/admin/', 'ABCD-EFGH'),
    'http://127.0.0.1:4850/admin/#code=ABCD-EFGH',
  );
  assert.match(written, /Stop with Ctrl\+C\n$/);
  assert.doesNotMatch(written, /Project/);
  /* the project it was started on is said between the two, and by nothing where it was started on none */
  assert.match(
    banner('http://127.0.0.1:4850/', 'ABCD-EFGH', '/home/dana/shop · design · main'),
    /admin\/\n {2}Project {5}\/home\/dana\/shop · design · main\n {2}Start code {2}ABCD-EFGH /,
  );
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
  for (const other of [
    undefined,
    '',
    '127.0.0.1',
    '127.0.0.1:4851',
    'example.com:4850',
    '127.0.0.1.example.com:4850',
  ]) {
    assert.ok(!ownHost(other, 4850), String(other));
  }
  assert.ok(ownOrigin('http://127.0.0.1:4850', '127.0.0.1:4850', 4850));
  assert.ok(ownOrigin('http://localhost:4850', 'localhost:4850', 4850));
  for (const other of [undefined, 'null', 'http://example.com', 'https://127.0.0.1:4850', 'http://127.0.0.1:4851']) {
    assert.ok(!ownOrigin(other, '127.0.0.1:4850', 4850), String(other));
  }
  /* a page of one name of the computer is not let in under the other */
  assert.ok(!ownOrigin('http://localhost:4850', '127.0.0.1:4850', 4850));
});

test('a deployment is read from the environment, with this computer alone as what it is without one', () => {
  assert.deepEqual(deploymentOf({}), ON_THIS_COMPUTER);
  const behind = deploymentOf({
    PLICEA_BIND_ADDRESS: '0.0.0.0',
    PLICEA_TRUSTED_HOSTS: 'ide.internal:8080, ide.internal:8080',
    PLICEA_PUBLIC_URL: 'https://ide.example.org',
    PLICEA_DATA_FOLDER: '/data/program',
  });
  assert.deepEqual(behind, {
    address: '0.0.0.0',
    hosts: ['ide.internal:8080', 'ide.example.org'],
    origins: ['https://ide.example.org'],
    publicUrl: 'https://ide.example.org/',
    folders: { data: '/data/program' },
    collaborate: { relays: [], stun: [] },
    toolProcesses: false,
  });
  assert.ok(!('error' in behind) && reachable(behind));
  /* tools run the commands they declare on a person's own computer, and where others reach it only where it says so */
  const local = deploymentOf({});
  assert.ok(!('error' in local) && local.toolProcesses);
  const allowed = deploymentOf({ PLICEA_BIND_ADDRESS: '0.0.0.0', PLICEA_TOOL_PROCESSES: 'on' });
  assert.ok(!('error' in allowed) && allowed.toolProcesses);
  const off = deploymentOf({ PLICEA_TOOL_PROCESSES: 'off' });
  assert.ok(!('error' in off) && !off.toolProcesses);
  assert.match((deploymentOf({ PLICEA_TOOL_PROCESSES: 'maybe' }) as { error: string }).error, /neither on nor off/);
  assert.ok(!reachable(ON_THIS_COMPUTER));
  for (const [name, value] of [
    ['PLICEA_BIND_ADDRESS', 'example.org'],
    ['PLICEA_TRUSTED_HOSTS', 'ide.example.org/path'],
    ['PLICEA_TRUSTED_ORIGINS', 'https://ide.example.org/'],
    ['PLICEA_TRUSTED_ORIGINS', 'ftp://ide.example.org'],
    ['PLICEA_PUBLIC_URL', 'ide.example.org'],
    ['PLICEA_DATA_FOLDER', 'relative/folder'],
    ['PLICEA_COLLABORATE_RELAYS', 'https://relay.example.org'],
    ['PLICEA_COLLABORATE_STUN', 'stun.example.org:3478'],
    ['PLICEA_COLLABORATE_TURN', 'turn.example.org name secret'],
    ['PLICEA_COLLABORATE_TURN', 'turn:turn.example.org name secret more'],
    ['PLICEA_COLLABORATE_TURN_SECRET', 'shared'],
  ] as const) {
    const read = deploymentOf({ [name]: value });
    assert.ok('error' in read && read.error.startsWith(name), `${name}=${value}`);
  }
});

test('a deployment names the relays, STUN servers and TURN server of a collaboration (spec 102, R11)', () => {
  const read = deploymentOf({
    PLICEA_COLLABORATE_RELAYS: 'wss://relay.example.org, wss://other.example.org',
    PLICEA_COLLABORATE_STUN: 'stun:stun.example.org:3478',
    PLICEA_COLLABORATE_TURN: ' turn:turn.example.org:3478  ada  s3cret ',
  });
  assert.ok(!('error' in read));
  assert.deepEqual(read.collaborate, {
    relays: ['wss://relay.example.org', 'wss://other.example.org'],
    stun: ['stun:stun.example.org:3478'],
    turn: { url: 'turn:turn.example.org:3478', username: 'ada', credential: 's3cret' },
  });
});

test('with a secret it shares with its TURN server, each person is given a TURN credential of their own that ends', () => {
  const read = deploymentOf({
    PLICEA_COLLABORATE_TURN: 'turn:turn.example.org:3478',
    PLICEA_COLLABORATE_TURN_SECRET: 'shared secret',
  });
  assert.ok(!('error' in read));
  assert.equal(read.collaborate.turn?.url, 'turn:turn.example.org:3478');
  const now = Date.UTC(2026, 11, 6, 12);
  const made = present(turnFor(read.collaborate.turn, 'dana', now), 'what turnFor answers');
  /* the name is when it ends, in seconds, and whom it is for; the credential is its HMAC-SHA1 under the secret */
  assert.equal(made.username, `${now / 1000 + TURN_HOURS * 3600}:dana`);
  assert.equal(made.credential, createHmac('sha1', 'shared secret').update(made.username).digest('base64'));
  assert.notEqual(
    present(turnFor(read.collaborate.turn, 'lee', now), 'what turnFor answers').credential,
    made.credential,
  );
  /* with a secret, the server is named by its address alone */
  const both = deploymentOf({ PLICEA_COLLABORATE_TURN: 'turn:t.example.org a b', PLICEA_COLLABORATE_TURN_SECRET: 's' });
  assert.ok('error' in both && both.error.startsWith('PLICEA_COLLABORATE_TURN '));
  /* and a credential that the deployment names is told as it is */
  assert.deepEqual(turnFor({ url: 'turn:t.example.org', username: 'ada', credential: 'c' }, 'dana'), {
    url: 'turn:t.example.org',
    username: 'ada',
    credential: 'c',
  });
});

test('a deployment adds the names and origins of a proxy in front of it, and nothing else', () => {
  const read = deploymentOf({ PLICEA_TRUSTED_HOSTS: 'ide.internal', PLICEA_PUBLIC_URL: 'https://ide.example.org/' });
  assert.ok(!('error' in read));
  assert.ok(ownHost('ide.example.org', 4850, read));
  assert.ok(ownHost('ide.internal', 4850, read));
  assert.ok(ownHost('127.0.0.1:4850', 4850, read), 'its own address stays');
  assert.ok(!ownHost('ide.example.org', 4850), 'not without the deployment');
  assert.ok(!ownHost('evil.example', 4850, read));
  assert.ok(ownOrigin('https://ide.example.org', 'ide.example.org', 4850, read));
  assert.ok(ownOrigin('https://ide.example.org', 'ide.internal', 4850, read), 'a proxy may name another host');
  assert.ok(!ownOrigin('https://evil.example', 'ide.example.org', 4850, read));
  assert.ok(!ownOrigin('https://ide.example.org', 'evil.example', 4850, read), 'a host it does not answer');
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
    /* what watches over the program asks whether it answers, by whatever address it has for it */
    const health = await ask(port, HEALTH_PATH, { Host: 'watcher.example' });
    assert.deepEqual([health.status, health.body], [200, 'ok']);
    /* no other site may frame a page */
    assert.equal(start.headers['x-frame-options'], 'DENY');
    /* and a page runs scripts of the program alone, inline ones none, frames only the program's, and is framed by
       nobody */
    assert.equal(start.headers['content-security-policy'], CONTENT_SECURITY_POLICY);
    for (const rule of [
      "script-src 'self' 'wasm-unsafe-eval'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      /* the website of a website bookmark, at an https address, besides the program's own pages */
      "frame-src 'self' https:",
    ]) {
      assert.ok(CONTENT_SECURITY_POLICY.split('; ').includes(rule), rule);
    }
    /* a page a tool serves (build.mjs, tools/pages/) may be framed, by a page of the program alone, and frames
       nothing but those itself */
    const framed = await ask(port, '/tools/pages/a-tool/a-page.html', own);
    assert.equal(framed.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(framed.headers['content-security-policy'], FRAMED_POLICY);
    for (const rule of ["script-src 'self' 'wasm-unsafe-eval'", "frame-ancestors 'self'", "frame-src 'self'"]) {
      assert.ok(FRAMED_POLICY.split('; ').includes(rule), rule);
    }
    /* the page of a collaboration's guest, its worker and the one that checks files run a tool of the host the guest
       agreed to, from its text */
    for (const path of ['/collaborate/', '/worker/main.js?start=nothing', '/tools/packages/checks.js']) {
      const guest = await ask(port, path, own);
      assert.equal(guest.headers['content-security-policy'], GUEST_POLICY, path);
    }
    assert.ok(GUEST_POLICY.split('; ').includes("script-src 'self' blob: 'wasm-unsafe-eval'"));
    assert.equal((await ask(port, '/login/', { Host: `localhost:${port}` })).body, '<p>login/index.html</p>');
    /* a name that was pointed at this computer */
    assert.equal((await ask(port, '/', { Host: `evil.example:${port}` })).status, 403);
    assert.equal((await ask(port, '/', { Host: '127.0.0.1' })).status, 403);
    assert.equal((await ask(port, '/', own, 'POST')).status, 405);
    for (const path of ['/nothing', '/../package.json', '/..%2f..%2fpackage.json', '/login/../../x']) {
      assert.equal((await ask(port, path, own)).status, 404, path);
    }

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

test("one listener serves both portals, or each has its own, and neither answers what is the other's", async () => {
  const files = (path: string): Page | undefined =>
    ['index.html', 'login/index.html', 'admin/index.html', 'offline/index.html', 'portal/boot.js'].includes(path)
      ? { type: 'text/html; charset=utf-8', body: Buffer.from(`<p>${path}</p>`) }
      : undefined;
  const served: string[] = [];
  let open = false;
  const portals = portalsOf(files, () => open, {
    user: () => served.push('user'),
    admin: () => served.push('admin'),
  });
  const page = (port: number): Record<string, string> => ({
    Host: `127.0.0.1:${port}`,
    Origin: `http://127.0.0.1:${port}`,
  });

  /* on one port: every page, and the storage of each portal at its own path */
  const one = await listen({ portals: [portals.user, portals.admin] });
  try {
    const own = { Host: `127.0.0.1:${one.port}` };
    /* not set up, every page of the user portal is the one that says so, and the administration portal answers */
    for (const path of ['/', '/login/']) {
      const answer = await ask(one.port, path, own);
      assert.equal(answer.status, 503, path);
      assert.equal(answer.body, '<p>offline/index.html</p>', path);
    }
    assert.equal((await ask(one.port, '/portal/boot.js', own)).status, 200);
    assert.equal((await ask(one.port, '/admin/', own)).body, '<p>admin/index.html</p>');
    open = true;
    assert.equal((await ask(one.port, '/login/', own)).body, '<p>login/index.html</p>');
    assert.equal(await connect(one.port, '/storage', page(one.port)), 'open');
    assert.equal(await connect(one.port, '/admin/storage', page(one.port)), 'open');
    assert.deepEqual(served, ['user', 'admin']);
    /* the checks of host and origin hold for the administration portal too (FR-004) */
    assert.equal((await ask(one.port, '/admin/', { Host: `evil.example:${one.port}` })).status, 403);
    assert.equal(await connect(one.port, '/admin/storage', { ...page(one.port), Origin: 'http://evil.example' }), 403);
  } finally {
    await one.close();
  }

  /* on two ports: each answers its own alone (FR-003, SC-006) */
  served.length = 0;
  const user = await listen({ portals: [portals.user] });
  const admin = await listen({ portals: [portals.adminAlone] });
  try {
    const ofUser = { Host: `127.0.0.1:${user.port}` };
    const ofAdmin = { Host: `127.0.0.1:${admin.port}` };
    assert.equal((await ask(user.port, '/login/', ofUser)).status, 200);
    assert.equal((await ask(user.port, '/admin/', ofUser)).status, 404);
    assert.equal(await connect(user.port, '/admin/storage', page(user.port)), 404);
    assert.equal((await ask(admin.port, '/admin/', ofAdmin)).status, 200);
    /* what its pages load is there, and no page of the user portal */
    assert.equal((await ask(admin.port, '/portal/boot.js', ofAdmin)).status, 200);
    for (const path of ['/', '/login/', '/offline/']) {
      assert.equal((await ask(admin.port, path, ofAdmin)).status, 404, path);
    }
    assert.equal(await connect(admin.port, '/storage', page(admin.port)), 404);
    assert.equal(await connect(admin.port, '/admin/storage', page(admin.port)), 'open');
    assert.equal(await connect(user.port, '/storage', page(user.port)), 'open');
    assert.deepEqual(served, ['admin', 'user']);
  } finally {
    await user.close();
    await admin.close();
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
  const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
  /* never set up, it says where it is set up, and opens the browser there with the code (spec 101, FR-007) */
  const fresh = await start([home], pages, text => said.push(text), { folders, open: address => opened.push(address) });
  assert.ok(fresh);
  await fresh.close();
  assert.deepEqual(said, [setUpBanner(fresh.admin, fresh.startCode, '', fresh.url)]);
  /* the administration portal is of another origin than the user portal: a port of its own, after the user portal's */
  assert.notEqual(new URL(fresh.admin).origin, new URL(fresh.url).origin);
  assert.ok(Number(new URL(fresh.admin).port) > fresh.port);
  assert.equal(new URL(fresh.admin).pathname, '/admin/');
  assert.deepEqual(opened, [`${fresh.admin}#code=${fresh.startCode}`]);
  said.length = opened.length = 0;
  await setUpIn(folders);
  const started = await start([home], pages, text => said.push(text), {
    folders,
    open: address => opened.push(address),
  });
  assert.ok(started);
  try {
    assert.deepEqual(said, [banner(started.url, started.startCode, '', started.admin)]);
    assert.deepEqual(opened, [`${started.url}login/#code=${started.startCode}`]);
    assert.match(started.startCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  } finally {
    await started.close();
  }
  /* started on a folder that holds a project, it says which: the repository, the root folder and the branch */
  const clone = await tempFolder('started');
  await write(clone, {
    '.adp': adp('root0000', 'Shop', 'structure-solution'),
    'design/.adp': adp('desi0000', 'Design', 'structure-solution'),
  });
  commit(clone);
  for (const [given, project] of [
    [[clone], `${clone} · main`],
    [[clone, '--root', 'design'], `${clone} · design · main`],
    [[join(clone, 'design'), '--root', 'design'], `${clone} · design · main`],
    [[join(clone, 'design')], `${clone} · design · main`],
  ] as const) {
    said.length = 0;
    const on = await start([...given, '--no-open'], pages, text => said.push(text), {
      folders: { data: join(home, 'data'), settings: join(home, 'settings') },
    });
    assert.ok(on);
    await on.close();
    assert.deepEqual(said, [banner(on.url, on.startCode, project, on.admin)]);
  }
  /* a root folder that holds no project is said, and the program lists the projects */
  said.length = 0;
  const none = await start([clone, '--root', 'nowhere', '--no-open'], pages, text => said.push(text), {
    folders: { data: join(home, 'data'), settings: join(home, 'settings') },
  });
  assert.ok(none);
  await none.close();
  assert.match(nth(said, 0), /nowhere holds no project: it has no \.adp file\.\n$/);
  assert.equal(said[1], banner(none.url, none.startCode, '', none.admin));
  /* what cannot be started says why, and starts nothing */
  said.length = 0;
  assert.equal(await start(['--loud'], pages, text => said.push(text)), null);
  assert.match(nth(said, 0), /--loud is not an argument of the program\.\nUsage: /);
  said.length = 0;
  assert.equal(await start([join(home, 'not-there')], pages, text => said.push(text)), null);
  assert.match(nth(said, 0), /not-there is not a folder on this computer/);
});

test('the project it is started on is the folder itself, the root folder that is named, or the one folder below that holds a project', async () => {
  const home = await tempFolder('started-on');
  const clone = join(home, 'shop');
  await write(clone, {
    '.adp': adp('root0000', 'Shop', 'structure-solution'),
    'design/.adp': adp('desi0000', 'Design', 'structure-solution'),
    'docs/.adp': adp('docs0000', 'Docs', 'structure-group'),
  });
  commit(clone);
  const of = async (folder: string, root = ''): Promise<unknown> => {
    const on = await startedOn(folder, root);
    return on && 'said' in on ? on.said : on && [on.repository, on.root, on.name];
  };
  assert.deepEqual(await of(clone), [clone, '', 'Shop']);
  assert.deepEqual(await of(clone, 'design'), [clone, 'design', 'Design']);
  /* the root folder is named from the root of the repository, wherever in it the program is started */
  assert.deepEqual(await of(join(clone, 'docs'), 'design'), [clone, 'design', 'Design']);
  assert.deepEqual(await of(join(clone, 'design'), ''), [clone, 'design', 'Design']);
  assert.deepEqual(await of(join(clone, 'design')), [clone, 'design', 'Design']);
  /* a folder that holds none itself: the one folder below it that does */
  assert.deepEqual(await of(home), [clone, '', 'Shop']);
  /* a folder of a project that is no project, a folder with two below it, and one with none: the list of projects */
  assert.equal(await of(join(clone, 'docs')), undefined);
  await write(home, { 'other/.adp': adp('othr0000', 'Other', 'structure-solution') });
  assert.equal(await of(home), undefined);
  assert.equal(await of(await tempFolder('started-on-nothing')), undefined);
  /* a root folder that was named and holds no project is said, and nothing is looked for below */
  assert.equal(await of(home, 'nowhere'), `${join(home, 'nowhere')} holds no project: it has no .adp file.`);
});

test('every account that signs in has the project the program was started on first in its list, to open, once', async () => {
  const clone = await tempFolder('started-list');
  await write(clone, { '.adp': adp('root0000', 'Shop', 'structure-solution') });
  commit(clone);
  const other = await tempFolder('started-other');
  await write(other, { '.adp': adp('othr0000', 'Other', 'structure-solution') });
  const started = await startedOn(clone, '');
  assert.ok(started && !('said' in started));
  const { workspace } = await program({ started });
  const dana = await account(workspace, 'Dana Lee', 'dana@example.test');
  const list = async (page = dana): Promise<unknown> => {
    const read = await page.wire.call(Projects.method.read, {});
    const name = (id: string): string => read.projects.find(project => project.id === id)?.name ?? '';
    return [read.projects.map(project => project.name), name(read.startedId), name(read.lastOpenedId)];
  };
  assert.deepEqual(await list(), [['Shop'], 'Shop', 'Shop']);
  /* a list somebody arranged since stays as it is: the project is entered once in a run of the program */
  await dana.wire.call(Projects.method.add, { folder: other });
  assert.deepEqual(await list(), [['Other', 'Shop'], 'Shop', 'Other']);
  /* another account has it too, and one that took it off its list is led to none */
  const eve = await account(workspace, 'Eve Park', 'eve@example.test');
  assert.deepEqual(await list(eve), [['Shop'], 'Shop', 'Shop']);
  const shop = (await eve.wire.call(Projects.method.read, {})).startedId;
  await eve.wire.call(Projects.method.forget, { projectId: shop });
  assert.deepEqual(await list(eve), [[], '', '']);
  assert.equal((await eve.wire.call(Projects.method.read, {})).startedId, '');
  assert.deepEqual(await list(), [['Other', 'Shop'], 'Shop', 'Other']);
  dana.wire.close();
  eve.wire.close();
  /* a program that was started on no project leads to none */
  const plain = await program();
  const fay = await account(plain.workspace, 'Fay Moss', 'fay@example.test');
  assert.deepEqual(await list(fay), [[], '', '']);
  fay.wire.close();
});

test('a variable set by the name it had before Plicea had its own is still read, and the name of now wins', () => {
  const former = deploymentOf({
    ADP_BIND_ADDRESS: '0.0.0.0',
    ADP_DATA_FOLDER: '/data/program',
    ADP_TOOL_PROCESSES: 'on',
  });
  assert.ok(!('error' in former));
  assert.equal(former.address, '0.0.0.0');
  assert.equal(former.folders.data, resolve('/data/program'));
  assert.equal(former.toolProcesses, true);
  const both = deploymentOf({ ADP_BIND_ADDRESS: '0.0.0.0', PLICEA_BIND_ADDRESS: '127.0.0.1' });
  assert.ok(!('error' in both));
  assert.equal(both.address, '127.0.0.1');
  /* what is wrong with it is told by the name of now */
  assert.match((deploymentOf({ ADP_BIND_ADDRESS: 'example.org' }) as { error: string }).error, /^PLICEA_BIND_ADDRESS /);
  assert.equal(gitTraceSet({ ADP_GIT_TRACE: '/tmp/trace' }), '/tmp/trace');
  assert.equal(gitTraceSet({ ADP_GIT_TRACE: '/tmp/old', PLICEA_GIT_TRACE: '/tmp/new' }), '/tmp/new');
});
