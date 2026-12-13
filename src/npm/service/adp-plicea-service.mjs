#!/usr/bin/env node
/* The command of the npm package @etalii/adp-plicea-service: npx @etalii/adp-plicea-service [folder] [arguments].
   It starts the program of a real workspace, the one file the build makes with the pages inside it, which the package
   carries beside this file as workspace/adp-workspace.mjs. The program reads its arguments as it does when node starts
   it, so everything `node adp-workspace.mjs` takes is taken here too. It needs Node.js 22 or newer and git 2.38 or
   newer; git is asked for by the program itself, which says how to get it. */
const [major] = process.versions.node.split('.').map(Number);
if (major < 22) {
  console.error(`Plicea needs Node.js 22 or newer; this is Node.js ${process.versions.node}. https://nodejs.org/`);
  process.exit(1);
}
await import('../workspace/adp-workspace.mjs');
