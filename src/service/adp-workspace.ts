/* The program as it is started: node adp-workspace.mjs. The pages it serves are built into it (build.mjs). */
import { packagedTools } from '../core/service/workspace/tools-packaged';
import { PACKAGES } from '../tools/packaged';
import '../core/service/workspace/stores-given';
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

/* A module of the packages, run: the program started as one executable (service-exe.mjs) imports no module of its own
   but Node's, so a package is run as the body of a function. The build makes each one a module that imports nothing,
   since Plicea lends it what it takes, and that ends in its exports (scripts/tool-package.mjs, tool-index.mjs). The
   body is that of an async function, so a package that waits at its top, as one that compiles WebAssembly does
   (library-xsd), is run as a module would be. */
const AsyncFunction = (async () => undefined).constructor as new (body: string) => () => Promise<unknown>;
const NAMED_EXPORTS = /\nexport\s*\{([^}]*)\};?\s*$/;
const DEFAULT_EXPORT = /^export default /;
function moduleOf(code: string, path: string): unknown {
  const named = NAMED_EXPORTS.exec(code);
  if (named) {
    const exported = named[1]!
      .split(',')
      .map(one => one.trim())
      .filter(Boolean)
      .map(one => {
        const [local, as = local] = one.split(/\s+as\s+/);
        return `${JSON.stringify(as)}: ${local}`;
      });
    // oxlint-disable-next-line no-new-func -- the code is a package the build made, carried inside the program
    return new AsyncFunction(`"use strict";\n${code.slice(0, named.index)}\nreturn { ${exported.join(', ')} };`)();
  }
  if (DEFAULT_EXPORT.test(code))
    // oxlint-disable-next-line no-new-func -- the index of the packages the build made, carried inside the program
    return {
      default: new Function(`"use strict";\nreturn ${code.replace(DEFAULT_EXPORT, '').replace(/;\s*$/, '')};`)(),
    };
  throw new Error(`${PACKAGES}/${path} is no module the program can run`);
}
/* the tools of the user portal come from their packages, which the build put beside the pages (tools-packaged.ts) */
const given = await packagedTools(async path => {
  const page = built.get(`${PACKAGES}/${path}`);
  if (!page) throw new Error(`The program has no ${PACKAGES}/${path}: it was built without its tools`);
  return moduleOf(Buffer.from(page.body, 'base64').toString('utf8'), path);
});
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
