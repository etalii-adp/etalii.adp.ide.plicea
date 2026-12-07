/* A hosted service for the tests: the backend the pages carry, behind a real WebSocket on localhost. It serves one
   world to every connection, as a service would, and can be stopped and started again to show what a page does
   meanwhile. The world is made of the example, or of what seeded makes of it. */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

export async function startService(seeded = example => example) {
  const out = 'test/out/e2e/service.mjs';
  await build({
    stdin: {
      contents: `export { makeWorld } from './src/service/backends/common/server'; export { exampleSeed } from './src/service/backends/_example'; export { serve } from './src/service/backends/common/wire/service';`,
      resolveDir: '.',
      loader: 'ts',
    },
    outfile: out,
    bundle: true,
    packages: 'external',
    platform: 'node',
    format: 'esm',
    target: 'node22',
    /* the version of the pages it serves, which the build wrote beside them (build.mjs) */
    define: { PLICEA_VERSION: JSON.stringify(readFileSync('dist/VERSION', 'utf8').trim()) },
    logLevel: 'warning',
  });
  const { makeWorld, exampleSeed, serve } = await import(pathToFileURL(resolve(out)).href);
  const world = makeWorld(seeded(await exampleSeed()));
  const service = { world, connections: 0, url: '', port: 0, stop: async () => {}, start: async () => {} };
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
        const socket = {
          send: data => {
            if (ws.readyState === WebSocket.OPEN) ws.send(data);
          },
          close: () => ws.close(),
          onopen: null,
          onmessage: null,
          onclose: null,
        };
        serve(world, socket);
        ws.on('message', data => socket.onmessage?.(new Uint8Array(data)));
        ws.on('close', () => socket.onclose?.());
      });
    });
  service.stop = () =>
    new Promise(done => {
      for (const ws of server.clients) ws.terminate();
      server.close(() => done());
    });
  await service.start();
  return service;
}
