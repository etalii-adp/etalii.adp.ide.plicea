/* Writes the service of Plicea as one executable (Peter, 2026-12-08): the program of a real workspace
   (dist/workspace/adp-workspace.mjs, built by npm run build) inside the Node.js that runs this script, as a single
   executable application, so it starts without a Node.js of the computer's own. winget installs it as the command
   plicea-service (winget.mjs). Node.js 25.5 or newer builds it (--build-sea), and the executable is for the system it is
   built on: the Outputs workflow builds it on Windows.

   node src/service/service-exe.mjs <version>   (after npm run build) writes out/plicea-service-<version>-<os>-x64[.exe] */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const version = process.argv[2];
if (!version) {
  console.error('Usage: node src/service/service-exe.mjs <version>');
  process.exit(2);
}
const program = 'dist/workspace/adp-workspace.mjs';
if (!existsSync(program)) {
  console.error(`${program} is missing: run npm run build first.`);
  process.exit(1);
}
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 25 || (major === 25 && minor < 5)) {
  console.error(`Node.js ${process.versions.node} cannot build a single executable from a module: 25.5 or newer can.`);
  process.exit(1);
}
const windows = process.platform === 'win32';
const os = windows ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
mkdirSync('out', { recursive: true });
const output = join('out', `plicea-service-${version}-${os}-${process.arch}${windows ? '.exe' : ''}`);
const config = join('out', 'service-sea.json');
writeFileSync(
  config,
  JSON.stringify({ main: program, mainFormat: 'module', output, disableExperimentalSEAWarning: true }, null, 2),
);
const built = spawnSync(process.execPath, ['--build-sea', config], { stdio: 'inherit' });
if (built.status !== 0) {
  process.exit(built.status ?? 1);
}
console.log(`Wrote ${output}`);
