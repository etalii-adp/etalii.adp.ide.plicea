/* Sends every request of the network clients in the examples to the public services they name, and says whether each
   answer is valid: node test/live/network-clients.mjs. It is started by hand, on a computer that reaches those services,
   and is no part of the checks of a pull request: a service of somebody else that is away for an hour breaks nothing of
   Plicea's. It exits with 1 where an answer is not valid. With the address of a gRPC service it lists the methods the
   service says it has instead, each with a message to fill in. */
import { build } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const TOOLS = ['rest', 'websockets', 'grpc', 'tcp', 'udp'];
const out = 'test/out/live';
mkdirSync(out, { recursive: true });
const entry = TOOLS.map(tool => {
  const folder = `./src/tools/adp-users/network-client-${tool}/0.0.1`;
  return `export { calls as ${tool} } from '${folder}/service/calls/calls';\nexport { form as ${tool}Form } from '${folder}/disk/disk';`;
}).join('\n');
await build({
  stdin: {
    contents: `${entry}\nexport { clientHost, made } from './src/tools/libraries/library-network-client/0.0.1/tests/client-host';`,
    resolveDir: '.',
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile: `${out}/network-clients.mjs`,
  logLevel: 'error',
});
const built = await import(pathToFileURL(resolve(out, 'network-clients.mjs')).href);

if (process.argv[2]) {
  const host = built.clientHost(() => ({
    client: 1,
    requests: [{ id: 'r', name: process.argv[2], address: process.argv[2] }],
  }));
  for (const one of await built.made(built.grpc, 'suggest', { request: 'r' }, host)) {
    console.log(`${one.value} (${one.label}) ${JSON.stringify(one.sets)}`);
  }
  process.exit(0);
}

const filesUnder = folder =>
  readdirSync(folder, { withFileTypes: true }).flatMap(one =>
    one.isDirectory() ? filesUnder(`${folder}/${one.name}`) : [`${folder}/${one.name}`],
  );
let wrong = 0;
for (const file of filesUnder('examples').filter(one => one.endsWith('.adp') && !one.endsWith('/.adp'))) {
  const text = readFileSync(file, 'utf8');
  const tool = /^kind: adp\/network-client-(\w+)@/m.exec(text)?.[1];
  if (!tool) {
    continue;
  }
  console.log(`\n${file}`);
  const document = built[`${tool}Form`].text.read(text);
  const host = built.clientHost(() => document);
  for (const request of document.requests) {
    const answer = await built.made(built[tool], 'send', { request: request.id }, host);
    const said = answer.error ?? `${answer.status ?? ''}, ${answer.received.length} received, ${answer.took.all} ms`;
    console.log(`  ${answer.valid ? 'valid    ' : 'NOT VALID'} ${request.name}: ${said}`);
    if (!answer.valid) {
      wrong++;
      for (const one of answer.judged.filter(each => !each.ok)) {
        console.log(`            ${one.said}: ${one.found ?? 'no'}`);
      }
      const [first] = answer.received;
      console.log(`            ${JSON.stringify(first?.text ?? first?.base64 ?? '').slice(0, 600)}`);
    }
  }
}
process.exit(wrong ? 1 : 0);
