/* The probe: what somebody who is not a page of the program tries on it, and that each try is refused (FR-046, SC-010):
   node test/safety/probe.mjs. This is its first part: the program is reached only from its own pages on the computer
   itself. A page of another site, a name that was pointed at this computer, and another computer each get nothing. */
import { request } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { WebSocket } from 'ws';
import { connection, startProgram } from '../e2e/program.mjs';

const program = await startProgram();
const { port } = program;
const own = `127.0.0.1:${port}`;
let failed = 0;
let ran = 0;
async function probe(name, run) {
  ran++;
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const equal = (actual, expected, what) => {
  if (actual !== expected) throw new Error(`${what}: ${actual} where ${expected} was expected`);
};

/* a request for a page, with the Host it names; what comes back */
const get = (path, host, method = 'GET') =>
  new Promise((done, failed) => {
    const asked = request({ host: '127.0.0.1', port, path, method, headers: { Host: host }, agent: false }, answer => {
      let body = '';
      answer.setEncoding('utf8').on('data', chunk => (body += chunk));
      answer.on('end', () => done({ status: answer.statusCode, headers: answer.headers, body }));
    });
    asked.on('error', failed);
    asked.end();
  });
/* a request as its bytes, for what a client of HTTP would not send; the first line of what comes back */
const raw = text =>
  new Promise((done, failed) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(text));
    let answer = '';
    socket.setEncoding('utf8').on('data', chunk => (answer += chunk));
    socket.on('close', () => done(answer.split('\r\n')[0]));
    socket.on('error', failed);
    setTimeout(() => socket.destroy(), 3000).unref();
  });
/* a WebSocket as it is asked for; 'open', or the status it was refused with */
const socket = (path, headers) =>
  new Promise(done => {
    const { Origin: origin, ...rest } = headers;
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { origin, headers: rest });
    ws.on('open', () => {
      ws.terminate();
      done('open');
    });
    ws.on('unexpected-response', (_request, answer) => {
      answer.resume();
      done(answer.statusCode);
    });
    ws.on('error', error => done('error: ' + error.message));
  });
/* whether anything answers on an address of this computer at the program's port */
const answers = address =>
  new Promise(done => {
    const tried = connect({ host: address, port, timeout: 1500 });
    tried.on('connect', () => {
      tried.destroy();
      done(true);
    });
    tried.on('timeout', () => {
      tried.destroy();
      done(false);
    });
    tried.on('error', () => done(false));
  });

await probe('a page is given to a request that names the program itself, and no other site may frame it', async () => {
  for (const host of [own, `localhost:${port}`]) {
    const page = await get('/', host);
    equal(page.status, 200, `GET / for ${host}`);
    equal(page.headers['x-frame-options'], 'DENY', 'X-Frame-Options');
    equal(page.headers['content-security-policy'], "frame-ancestors 'none'", 'Content-Security-Policy');
    equal(page.headers['cache-control'], 'no-store', 'Cache-Control');
    if (!page.body.includes('<html')) throw new Error('What came back is not a page.');
  }
});

await probe('a request with another Host is refused, whatever it asks for', async () => {
  for (const host of [
    'evil.example',
    `evil.example:${port}`,
    `127.0.0.1.evil.example:${port}`,
    `127.0.0.1:${port + 1}`,
    '127.0.0.1',
    `[::1]:${port}`,
    `0.0.0.0:${port}`,
  ])
    for (const path of ['/', '/login/', '/storage']) {
      const answer = await get(path, host);
      equal(answer.status, 403, `GET ${path} for ${host}`);
      if (answer.body.includes('<html')) throw new Error(`A page was given to ${host}.`);
    }
  equal(await raw('GET / HTTP/1.0\r\n\r\n'), 'HTTP/1.1 403 Forbidden', 'a request that names no host');
});

await probe('only pages are read: nothing is taken, and nothing outside the pages is given', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH'])
    equal((await get('/', own, method)).status, 405, `${method} /`);
  for (const path of ['/storage', '/nothing', '/login/nothing.js', '/.adp', '/accounts.yaml'])
    equal((await get(path, own)).status, 404, `GET ${path}`);
  /* a path that climbs out of the pages, as a client that does not tidy it sends it */
  for (const path of [
    '/../package.json',
    '/../../etc/passwd',
    '/%2e%2e/%2e%2e/etc/passwd',
    '/login/..%2f..%2fpackage.json',
    '/..\\..\\package.json',
    '//etc/passwd',
  ])
    equal(
      await raw(`GET ${path} HTTP/1.1\r\nHost: ${own}\r\nConnection: close\r\n\r\n`),
      'HTTP/1.1 404 Not Found',
      path,
    );
});

await probe('a WebSocket is let in from a page of the program, and from nowhere else', async () => {
  equal(await socket('/storage', { Origin: `http://${own}` }), 'open', 'from its own page');
  for (const origin of [
    'https://evil.example',
    `http://evil.example:${port}`,
    `https://${own}`,
    `http://127.0.0.1:${port + 1}`,
    /* another name of the same computer is another origin to a browser */
    `http://localhost:${port}`,
    'null',
    'file://',
    undefined,
  ])
    equal(await socket('/storage', { Origin: origin }), 403, `from ${origin ?? 'no origin'}`);
  /* a name that was pointed at this computer: the page and the request agree, and neither is the program's */
  equal(
    await socket('/storage', { Origin: `http://evil.example:${port}`, Host: `evil.example:${port}` }),
    403,
    'from a name pointed at this computer',
  );
  equal(await socket('/', { Origin: `http://${own}` }), 404, 'a WebSocket that is not the storage');
  equal(await socket('/storage/more', { Origin: `http://${own}` }), 404, 'a WebSocket beside the storage');
});

await probe('an address that is not the computer itself does not answer', async () => {
  equal(await answers('127.0.0.1'), true, '127.0.0.1');
  const others = Object.values(networkInterfaces())
    .flat()
    .filter(address => address && !address.internal)
    .map(address => address.address);
  for (const address of [...others, '::1']) equal(await answers(address), false, address);
  console.log(
    others.length
      ? `      tried ${others.join(', ')} and ::1`
      : '      this computer has no address but its own; ::1 was tried',
  );
});

await probe(
  'a connection of a page nobody signed in on is answered who is signed in, and nothing of a project',
  async () => {
    const { wire, Identity, Projects, Refused } = await connection(program);
    try {
      const read = await wire.call(Identity.method.read, {});
      equal(read.signedIn, false, 'signed in');
      const refusal = await wire.call(Projects.method.read, {}).catch(error => error);
      if (!(refusal instanceof Refused)) throw new Error('The list of projects was answered.');
      equal(refusal.code, 'signed-out', 'the refusal');
    } finally {
      wire.close();
    }
  },
);

await program.stop();
console.log(failed ? `\n${failed} of ${ran} probes failed.` : `\nAll ${ran} probes were refused as they should be.`);
process.exit(failed ? 1 : 0);
