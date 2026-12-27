/* A hosted service for the tests: the program's service on the examples (etalii.adp spec 109), as a worker runs it in
   a page, behind a real WebSocket on localhost. It serves one set of files to every connection, as a service would,
   and can be stopped and started again to show what a page does meanwhile. A page that reaches it is the examples'
   person, as a page of the examples is: the service puts that person's sign-in into the page's hello. */
import { build } from 'esbuild';
import { toolSources } from '../../scripts/tools.mjs';
import { readFileSync } from 'node:fs';
import { readdir, readFile, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

/* written maps the examples' repository before a page reaches the service: it is handed the folder of that repository */
export async function startService(written = () => Promise.resolve()) {
  const out = 'test/out/e2e/service.mjs';
  await build({
    stdin: {
      contents: `import './test/unit/tools-given';
export { workerOn, connects } from './test/unit/example-server';
export { EnvelopeSchema } from './src/core/storage/gen/adp/storage/v1/envelope_pb';
export { fromBinary, toBinary } from '@bufbuild/protobuf';`,
      resolveDir: '.',
      loader: 'ts',
    },
    outfile: out,
    bundle: true,
    plugins: [toolSources()],
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    packages: 'external',
    platform: 'node',
    format: 'esm',
    target: 'node22',
    /* the version of the pages it serves, which the build wrote beside them (build.mjs) */
    define: { PLICEA_VERSION: JSON.stringify(readFileSync('dist/pages/VERSION', 'utf8').trim()) },
    logLevel: 'warning',
  });
  const { workerOn, connects, EnvelopeSchema, fromBinary, toBinary } = await import(pathToFileURL(resolve(out)).href);
  const folder = await mkdtemp(join(tmpdir(), 'hosted-service-'));
  const shown = workerOn(folder, 'examples');
  await shown.ready();
  const repository = join(folder, 'plicea');
  await written(repository);
  const reached = connects(shown);
  /* the page's hello with the sign-in of the examples' person, where the page brought none, until somebody signed out:
     from then on the sign-in is the page's own, as in a tab of the examples (CloneWire) */
  let signedOut = false;
  const signedIn = (data, session) => {
    const envelope = fromBinary(EnvelopeSchema, data);
    if (envelope.kind.case === 'request' && envelope.kind.value.method === 'adp.storage.v1.Identity/SignOut') {
      signedOut = true;
    }
    if (envelope.kind.case !== 'hello' || envelope.kind.value.session || signedOut) {
      return data;
    }
    envelope.kind.value.session = session;
    return toBinary(EnvelopeSchema, envelope);
  };
  /* whether a file of the repository names an item so */
  const holds = async (name, under = repository) => {
    for (const entry of await readdir(under, { withFileTypes: true })) {
      if (entry.name === '.git') {
        continue;
      }
      const path = join(under, entry.name);
      if (entry.isDirectory() ? await holds(name, path) : (await readFile(path, 'utf8')).includes(`name: "${name}"`)) {
        return true;
      }
    }
    return false;
  };
  /* Over once the service has left its files alone and told no page anything for a moment: what it does on after an
     answer, as asking git again what changed, takes as long as the computer needs. The service runs in this process, so
     its reading and writing are this process's. A moment is so many looks one after the other and not a time, as a
     process that computes looks at nothing meanwhile. */
  let told = 0;
  const RESTS = 40;
  const rested = async (within = 15_000) => {
    const until = Date.now() + within;
    for (let still = 0, last = told; still < RESTS && Date.now() < until; still++) {
      await new Promise(done => setTimeout(done, 10));
      if (told !== last || process.getActiveResourcesInfo().some(what => what.startsWith('FSReq'))) {
        last = told;
        still = -1;
      }
    }
  };
  const service = {
    repository,
    holds,
    rested,
    connections: 0,
    url: '',
    port: 0,
    stop: () => Promise.resolve(),
    start: () => Promise.resolve(),
  };
  let server = null;
  service.start = () =>
    new Promise(done => {
      server = new WebSocketServer({ host: '127.0.0.1', port: service.port }, () => {
        service.port = server.address().port;
        service.url = `ws://127.0.0.1:${service.port}`;
        done();
      });
      server.on('connection', ws => {
        service.connections++;
        ws.binaryType = 'nodebuffer';
        const socket = reached.connect();
        /* what the page says before the worker's side is open waits for it */
        let open = false;
        const early = [];
        const pass = data => socket.send(signedIn(new Uint8Array(data), socket.session));
        socket.onopen = () => {
          open = true;
          for (const data of early.splice(0)) {
            pass(data);
          }
        };
        socket.onmessage = data => {
          told++;
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(data);
          }
        };
        socket.onclose = () => {
          ws.close();
        };
        ws.on('message', data => (open ? pass(data) : early.push(data)));
        ws.on('close', () => socket.close());
      });
    });
  service.stop = () =>
    new Promise(done => {
      for (const ws of server.clients) {
        ws.terminate();
      }
      server.close(() => {
        done();
      });
    });
  /* stops it for good: the worker and its folder go */
  service.end = async () => {
    await service.stop();
    reached.control.close();
    await shown.close();
    await rm(folder, { recursive: true, force: true });
  };
  await service.start();
  return service;
}
