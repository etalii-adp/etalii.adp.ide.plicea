/* Puts Plicea's three npm packages together from the build, and packs each into out/npm/<name>-<version>.tgz:

   - @etalii/adp-plicea-service: the program of a real workspace, the one file the build makes with the pages inside it,
     with the command adp-plicea-service (and plicea-service, as winget names it) that starts it on a folder;
   - @etalii/adp-plicea-desktop: the desktop app of src/desktop/ with that program beside it, and the command
     adp-plicea-desktop that starts it in Electron, which the package depends on;
   - @etalii/plicea: the command plicea, which starts the desktop app through @etalii/adp-plicea-desktop.

   Each is written to out/npm/<folder>/ first, where it can be read before it is packed. The version is the release's,
   which the three share; @etalii/plicea depends on the desktop package of that same version. publish.mjs publishes
   the packed files.

   node src/npm/pack.mjs <version>   (after npm run build) */
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProgram } from '../../scripts/programs.mjs';
import { PROGRAM } from '../service/fresh.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const version = process.argv[2];
if (!version) {
  console.error('Usage: node src/npm/pack.mjs <version>');
  process.exit(2);
}
const program = join(root, PROGRAM);
if (!existsSync(program)) {
  console.error(`${PROGRAM} is missing: run npm run build first.`);
  process.exit(1);
}
const out = join(root, 'out', 'npm');
const desktop = JSON.parse(await readFile(join(root, 'src/desktop/package.json'), 'utf8'));

/* what every package says of itself; the repository is what npm's provenance checks the publishing workflow against */
const common = folder => ({
  version,
  author: desktop.author,
  license: desktop.license,
  homepage: desktop.homepage,
  repository: {
    type: 'git',
    url: 'git+https://github.com/etalii-adp/etalii.adp.ide.plicea.git',
    directory: `src/npm/${folder}`,
  },
  bugs: { url: 'https://github.com/etalii-adp/etalii.adp.ide.plicea/issues' },
  keywords: ['plicea', 'adp', 'git', 'workspace', 'diagrams', 'designers', 'editors'],
  engines: { node: '>=22' },
});

const packages = [
  {
    folder: 'service',
    manifest: {
      name: '@etalii/adp-plicea-service',
      ...common('service'),
      description:
        'Plicea, where every context unfolds, as a service: the program of a workspace on your own git repositories, which serves its pages to your browser.',
      type: 'module',
      bin: {
        'adp-plicea-service': 'bin/adp-plicea-service.mjs',
        'plicea-service': 'bin/adp-plicea-service.mjs',
      },
    },
    files: [
      ['src/npm/service/adp-plicea-service.mjs', 'bin/adp-plicea-service.mjs'],
      [PROGRAM, 'workspace/adp-workspace.mjs'],
    ],
  },
  {
    folder: 'desktop',
    manifest: {
      name: '@etalii/adp-plicea-desktop',
      productName: desktop.productName,
      ...common('desktop'),
      description: desktop.description,
      main: desktop.main,
      desktopName: desktop.desktopName,
      bin: { 'adp-plicea-desktop': 'bin/adp-plicea-desktop.mjs' },
      exports: { './start': './bin/adp-plicea-desktop.mjs', './package.json': './package.json' },
      /* the same Electron the installers are built with */
      dependencies: { electron: desktop.devDependencies.electron },
    },
    files: [
      ['src/npm/desktop/adp-plicea-desktop.mjs', 'bin/adp-plicea-desktop.mjs'],
      ...desktop.build.files.filter(file => file !== 'package.json').map(file => [`src/desktop/${file}`, file]),
      /* the logo the app shows in the taskbar and the Dock when it runs from this package (main.cjs) */
      ['src/desktop/build/icon.png', 'build/icon.png'],
      [PROGRAM, 'program/adp-workspace.mjs'],
    ],
  },
  {
    folder: 'plicea',
    manifest: {
      name: '@etalii/plicea',
      ...common('plicea'),
      description:
        'Plicea, where every context unfolds: npx @etalii/plicea opens the desktop app on a folder of your own computer.',
      type: 'module',
      bin: { plicea: 'bin/plicea.mjs' },
      dependencies: { '@etalii/adp-plicea-desktop': version },
    },
    files: [['src/npm/plicea/plicea.mjs', 'bin/plicea.mjs']],
  },
];

await rm(out, { recursive: true, force: true });
for (const { folder, manifest, files } of packages) {
  const into = join(out, folder);
  for (const [from, to] of [...files, [`src/npm/${folder}/README.md`, 'README.md'], ['LICENSE', 'LICENSE']]) {
    await mkdir(dirname(join(into, to)), { recursive: true });
    await copyFile(join(root, from), join(into, to));
  }
  await writeFile(join(into, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  /* npm pack prints the name of the file it wrote */
  const packed = runProgram('npm', ['pack', '--pack-destination', out], {
    cwd: into,
    encoding: 'utf8',
  });
  if (packed.status !== 0) {
    console.error(packed.error?.message ?? '', packed.stdout ?? '', packed.stderr ?? '');
    process.exit(packed.status ?? 1);
  }
  console.log(`${manifest.name}@${version}: out/npm/${packed.stdout.trim().split('\n').pop()}`);
}
