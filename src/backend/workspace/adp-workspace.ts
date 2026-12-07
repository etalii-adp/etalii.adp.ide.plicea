/* The program as it is started: node adp-workspace.mjs. The pages it serves are built into it (build.mjs). */
import pages from 'adp-pages';
import { start } from './main';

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
