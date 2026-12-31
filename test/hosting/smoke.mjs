/* Starts the program of the download (src/container/package.mjs) from its own folder, where no node_modules is, and checks
   that it says where its set-up is and answers there. Its data and settings go to a folder of the test's own.

   node test/hosting/smoke.mjs <folder of the download>
   node test/hosting/smoke.mjs --exe <executable> <version>   the service as one executable (src/service/service-exe.mjs) */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const exe = process.argv[2] === '--exe';
const folder = process.argv[exe ? 3 : 2];
if (!folder || (exe && !process.argv[4])) {
  console.error('Usage: node test/hosting/smoke.mjs <folder of the download> | --exe <executable> <version>');
  process.exit(2);
}
/* what starts the program: node with the program of the download, or the executable on its own */
const [command, ...before] = exe ? [resolve(folder)] : [process.execPath, resolve(folder, 'adp-workspace.mjs')];
/* the program says the version of its download, which the build wrote into it from the tag (src/core/service/version.ts) */
const version = exe ? process.argv[4] : (await readFile(resolve(folder, 'VERSION'), 'utf8')).trim();
const said = spawnSync(command, [...before, '--version'], { encoding: 'utf8' });
if (said.stdout.trim() !== `Plicea ${version}`) {
  console.error(`The program says "${said.stdout.trim()}" for --version, not "Plicea ${version}".`);
  process.exit(1);
}
console.log(`ok the program says it is Plicea ${version}`);
const scratch = await mkdtemp(join(tmpdir(), 'plicea-hosting-'));
const program = spawn(command, [...before, scratch, '--no-open'], {
  cwd: scratch,
  env: { ...process.env, PLICEA_DATA_FOLDER: join(scratch, 'data'), PLICEA_SETTINGS_FOLDER: join(scratch, 'settings') },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let output = '';
const setUp = await new Promise((done, failed) => {
  const timer = setTimeout(() => {
    failed(new Error(`the program said no set-up within 30 seconds:\n${output}`));
  }, 30_000);
  program.stdout.on('data', chunk => {
    output += chunk;
    const found = /^\s+Set up\s+(\S+)/m.exec(output);
    if (found && output.includes('Stop with Ctrl+C')) {
      clearTimeout(timer);
      done(found[1]);
    }
  });
  program.on('exit', code => {
    failed(new Error(`the program stopped (${code}):\n${output}`));
  });
}).catch(error => {
  console.error(`FAIL ${error.message}`);
  return undefined;
});
let ok = false;
if (setUp) {
  const status = await fetch(setUp).then(
    response => response.status,
    () => 0,
  );
  ok = status === 200;
  console.log(
    ok ? `ok the program of the download answers its set-up at ${setUp}` : `FAIL ${setUp} answered ${status}`,
  );
}
/* Windows keeps the folder a program runs in until it has stopped, so the folder is removed once it has */
if (program.exitCode === null && program.signalCode === null) {
  const stopped = new Promise(done => program.once('exit', done));
  program.kill();
  await stopped;
}
await rm(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
process.exit(ok ? 0 : 1);
