/* Installs the three npm packages pack.mjs wrote (src/npm/), as npx installs them, and starts what they start:
   the service from its command, as test/hosting/smoke.mjs starts a download, and the desktop app through the command of
   @etalii/plicea, as test/desktop/smoke.mjs starts an app. They are installed without running any install script, as
   npm 12 installs them, so that the desktop package has to fetch Electron itself.

   node test/npm/smoke.mjs <version>   (after node src/npm/pack.mjs <version>; on Linux under xvfb-run) */
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const version = process.argv[2];
if (!version) {
  console.error('Usage: node test/npm/smoke.mjs <version>');
  process.exit(2);
}
const windows = process.platform === 'win32';
const run = (command, args, options = {}) => {
  const done = spawnSync(command, args, { stdio: 'inherit', shell: windows, ...options });
  if (done.status !== 0) {
    console.error(`FAIL ${command} ${args.join(' ')} ended with ${done.status}`);
    process.exit(1);
  }
  return done;
};
const packed = name => join(root, 'out', 'npm', `etalii-${name}-${version}.tgz`);
const scratch = await mkdtemp(join(tmpdir(), 'plicea-npm-'));
try {
  await writeFile(join(scratch, 'package.json'), '{ "private": true }\n');
  run(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      packed('adp-plicea-service'),
      packed('adp-plicea-desktop'),
      packed('plicea'),
    ],
    { cwd: scratch },
  );
  console.log('ok the three packages install together, without install scripts');
  const bin = name => join(scratch, 'node_modules', '.bin', windows ? `${name}.cmd` : name);
  run(process.execPath, [join(root, 'test/hosting/smoke.mjs'), '--exe', bin('adp-plicea-service'), version]);
  console.log('ok the command of @etalii/adp-plicea-service starts the program');
  const where = run(bin('plicea'), ['--where'], {
    cwd: scratch,
    stdio: ['ignore', 'pipe', 'inherit'],
    encoding: 'utf8',
  });
  const { electron, app } = JSON.parse(where.stdout.trim().split('\n').pop());
  console.log(`ok the command of @etalii/plicea fetched Electron (${electron}) for the app in ${app}`);
  run(process.execPath, [join(root, 'test/desktop/smoke.mjs'), electron, '--app', app]);
  console.log('ok the desktop app of the npm package starts the program and stops it again');
} finally {
  await rm(scratch, { recursive: true, force: true });
}
