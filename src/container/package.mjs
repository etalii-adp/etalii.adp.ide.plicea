/* Writes the download of Plicea that is hosted by whoever downloads it: the program of a real workspace, built as one
   file with the pages inside it (build.mjs), with what it needs to be started and run in a container, into
   out/plicea-<version>/. The Build workflow makes a .zip and a .tar.gz of that folder.

   node src/container/package.mjs <version>   (after npm run build) */
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const version = process.argv[2];
if (!version) {
  console.error('Usage: node src/container/package.mjs <version>');
  process.exit(2);
}
const program = 'dist-workspace/adp-workspace.mjs';
if (!existsSync(program)) {
  console.error(`${program} is missing: run npm run build first.`);
  process.exit(1);
}
const folder = join('out', `plicea-${version}`);
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
await copyFile(program, join(folder, 'adp-workspace.mjs'));
await copyFile('LICENSE', join(folder, 'LICENSE'));
await copyFile('src/container/Dockerfile', join(folder, 'Dockerfile'));
const readme = (await readFile('src/container/README.md', 'utf8')).replaceAll('{{version}}', version);
await writeFile(join(folder, 'README.md'), readme);
await writeFile(join(folder, 'VERSION'), `${version}\n`);
console.log(`Wrote ${folder}`);
