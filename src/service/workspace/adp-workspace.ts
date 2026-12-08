/* The program as it is started: node adp-workspace.mjs. The pages it serves are built into it (build.mjs). */
import pages from 'adp-pages';
import { startLogging } from './logging';
import { start } from './main';
import { VERSION } from '../version';

/* node adp-workspace.mjs --version says the version and starts nothing */
if (process.argv.includes('--version')) {
  process.stdout.write(`Plicea ${VERSION}\n`);
  process.exit(0);
}

startLogging();

const built = new Map(Object.entries(pages));
const started = await start(
  process.argv.slice(2),
  path => {
    const page = built.get(path);
    return page && { type: page.type, body: Buffer.from(page.body, 'base64') };
  },
  text => process.stdout.write(text),
);
if (!started) process.exit(1);
