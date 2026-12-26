/* What is done to the app once electron-builder put it together, before it is put in its installer: the tools that can
   be taken out of Plicea are copied into the folder tools/ beside the program, and the app is signed for macOS. */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/* the packages of the tools as the build made them (scripts/tool-index.mjs) */
const PACKAGES = join(import.meta.dirname, '..', '..', 'dist', 'pages', 'tools', 'packages');

/* what the folder says to a person who opens it */
const README = `The tools of Plicea that can be taken out of it, a folder each (<tool>@<version>).

To take a tool out of Plicea, remove its folder. It is switched off for every project a moment later, with every tool
that cannot run without it, and once Plicea starts again it is not there at all. Settings, Tools lists this folder
among the folders tools are found in, and a package of a tool put here is added to every project.

Installing a newer version of Plicea brings back every tool that comes with it.
`;

/* The tools of the user portal that are no system tools (removable in index.json) are copied, each as its package's
   folder, into tools/ of the app's resources, where the program takes them from (src/desktop/main.mjs, --tools; Peter,
   2026-12-21): a tool is taken out of an installed Plicea by removing its folder there. */
function copyTools(resources) {
  const index = JSON.parse(readFileSync(join(PACKAGES, 'index.json'), 'utf8'));
  const into = join(resources, 'tools');
  mkdirSync(into, { recursive: true });
  let copied = 0;
  for (const one of index.tools.filter(tool => tool.removable)) {
    const from = join(PACKAGES, one.package);
    if (!existsSync(join(from, 'tool.json'))) {
      throw new Error(`The build has no package of ${one.tool} in ${from}`);
    }
    cpSync(from, join(into, one.package), { recursive: true });
    copied++;
  }
  if (into.split(/[\\/]/).includes('..')) {
    throw new Error(`${into} climbs out of its folder with ..`);
  }
  writeFileSync(join(into, 'README.txt'), README);
  console.log(`  • ${copied} tools copied into ${into}`);
}

/** What electron-builder calls once it put the app together: the tools are copied into it, and a macOS app is signed. */
export function afterPack(context) {
  const name = context.packager.appInfo.productFilename;
  const mac = context.electronPlatformName === 'darwin';
  copyTools(
    mac ? join(context.appOutDir, `${name}.app`, 'Contents', 'Resources') : join(context.appOutDir, 'resources'),
  );
  /* Signs the app for macOS ad hoc, with no certificate, before it is put in its disk image: an Apple silicon Mac runs
     no app whose code is not signed at all, and electron-builder signs nothing without a certificate. A Mac that
     downloads it still asks the person to allow it once (README of src/desktop/). */
  if (!mac) {
    return;
  }
  const app = join(context.appOutDir, `${name}.app`);
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
}
