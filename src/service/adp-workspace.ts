/* The program as it is started: node adp-workspace.mjs. The pages it serves are built into it (build.mjs). */
import { packagedTools } from '../core/service/workspace/tools-packaged';
import '../core/service/workspace/git-host';
import pages from 'adp-pages';
import { startLogging } from './logging';
import { examplesInArchive, useExamples } from '../core/service/workspace/examples';
import { start } from './main';
import { VERSION } from '../core/service/version';

/* node adp-workspace.mjs --version says the version and starts nothing */
if (process.argv.includes('--version')) {
  process.stdout.write(`Plicea ${VERSION}\n`);
  process.exit(0);
}

startLogging();

const built = new Map(Object.entries(pages));
const fileOf = (path: string): Buffer | undefined => {
  const page = built.get(path);
  return page && Buffer.from(page.body, 'base64');
};
/* the tools of the user portal come from their packages, which the build put beside the pages (tools-packaged.ts) */
const given = await packagedTools(fileOf);
/* the example archive the build put beside the pages is the New Project wizard's examples, and no page */
const ARCHIVE = 'examples.bin';
const archive = built.get(ARCHIVE);
built.delete(ARCHIVE);
if (archive) useExamples(examplesInArchive(Buffer.from(archive.body, 'base64'), '/plicea/examples'));
const started = await start(
  process.argv.slice(2),
  path => {
    const page = built.get(path);
    return page && { type: page.type, body: Buffer.from(page.body, 'base64') };
  },
  text => process.stdout.write(text),
  { tools: given },
);
if (!started) process.exit(1);
