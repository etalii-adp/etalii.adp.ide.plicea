/* Starts the program of the download (hosting/package.mjs) from its own folder, where no node_modules is, and checks
   that it says where its set-up is and answers there. Its data and settings go to a folder of the test's own.

   node test/hosting/smoke.mjs <folder of the download> */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: node test/hosting/smoke.mjs <folder of the download>');
  process.exit(2);
}
/* the program says the version of its download, which the build wrote into it from the tag (src/service/version.ts) */
const version = (await readFile(resolve(folder, 'VERSION'), 'utf8')).trim();
const said = spawnSync(process.execPath, [resolve(folder, 'adp-workspace.mjs'), '--version'], { encoding: 'utf8' });
if (said.stdout.trim() !== `Plicea ${version}`) {
  console.error(`The program says "${said.stdout.trim()}" for --version, not "Plicea ${version}".`);
  process.exit(1);
}
console.log(`ok the program says it is Plicea ${version}`);
const scratch = await mkdtemp(join(tmpdir(), 'plicea-hosting-'));
const program = spawn(process.execPath, [resolve(folder, 'adp-workspace.mjs'), scratch, '--no-open'], {
  cwd: scratch,
  env: { ...process.env, ADP_DATA_FOLDER: join(scratch, 'data'), ADP_SETTINGS_FOLDER: join(scratch, 'settings') },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let output = '';
const setUp = await new Promise((done, failed) => {
  const timer = setTimeout(() => failed(new Error(`the program said no set-up within 30 seconds:\n${output}`)), 30_000);
  program.stdout.on('data', chunk => {
    output += chunk;
    const found = /^\s+Set up\s+(\S+)/m.exec(output);
    if (found && /Stop with Ctrl\+C/.test(output)) {
      clearTimeout(timer);
      done(found[1]);
    }
  });
  program.on('exit', code => failed(new Error(`the program stopped (${code}):\n${output}`)));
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
program.kill();
await rm(scratch, { recursive: true, force: true });
process.exit(ok ? 0 : 1);
