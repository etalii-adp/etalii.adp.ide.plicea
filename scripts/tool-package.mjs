/* Makes a package of a version of a tool (src/tools/loaded.ts): node scripts/tool-package.mjs <folder of the tool> --version
   <version> --out <folder>. The tool's folder is one of src/tools/<set>/, as Plicea's own tools are; the package is
   written to <folder>/<tool>/: tool.json, with the tools it depends on, client.js with what the pages read of it, service.js with what the service
   reads, and style.css with its styles where it has any. Put that folder in a folder Plicea looks in, or commit it at
   the root of a repository with the tag <tool>@<version>, and Plicea finds that version of the tool (the settings
   toolLocations.folders and toolLocations.repositories).

   What the tool imports of what is not its own is not copied into the package: Plicea lends it (tool-modules.mjs), so
   that the package runs with the page and the service that load it. A package of npm that Plicea does not lend is
   copied in. */
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { lentModules, lentName, resolved } from './tool-modules.mjs';
import { needsIn, statementOf } from './tool-needs.mjs';

const ROOT = resolve('.');
/* what each side's code holds of the tool, by the names src/tools/loaded.ts reads, from whichever file has it */
const EXPORTS = {
  client: [
    ['tool', ['tool.ts']],
    ['client', ['client/client.ts', 'client/tool.ts']],
    ['service', ['service/service.ts', 'service/tool.ts']],
    ['reads', ['client/reads.ts']],
  ],
  service: [
    ['tool', ['tool.ts']],
    ['service', ['service/service.ts', 'service/tool.ts']],
    ['reads', ['client/reads.ts']],
  ],
};
const NAMED = { tool: 'tool', client: 'tool', service: 'tool', reads: 'reads' };

/* the code that asks Plicea for a module it lends, in place of the module */
const lending = name => `const lent = globalThis.__pliceaModules && globalThis.__pliceaModules[${JSON.stringify(name)}];
if (!lent) throw new Error(${JSON.stringify(`This Plicea does not lend ${name}, which this version of the tool needs.`)});
module.exports = Object.assign({}, lent, { __esModule: true });`;

function lend(folder, lent) {
  const own = folder + sep;
  return {
    name: 'lend',
    setup(on) {
      on.onResolve({ filter: /.*/ }, args => {
        if (args.kind === 'entry-point' || args.namespace === 'lent') return undefined;
        if (args.path.startsWith('.')) {
          const reached = resolved(join(args.resolveDir, 'x.ts'), args.path);
          if (!reached) return undefined;
          if (reached.startsWith(own)) return { path: reached };
          const name = lentName(ROOT, reached);
          if (!lent.has(name))
            throw new Error(`${name} is not the tool's own and Plicea does not lend it (tool-modules.mjs).`);
          return { path: name, namespace: 'lent' };
        }
        return lent.has(args.path) ? { path: args.path, namespace: 'lent' } : undefined;
      });
      on.onLoad({ filter: /.*/, namespace: 'lent' }, args => ({ contents: lending(args.path), loader: 'js' }));
    },
  };
}

/* writes the package of the tool in folder at version into out, and says where */
export async function packageTool(folder, version, out, { plicea = 'dev' } = {}) {
  const tool = basename(folder);
  if (!existsSync(join(folder, 'tool.ts'))) throw new Error(`${folder} has no tool.ts: it is no folder of a tool.`);
  const lent = lentModules(ROOT);
  const into = join(out, tool);
  mkdirSync(into, { recursive: true });
  const files = {};
  for (const side of ['client', 'service']) {
    const lines = EXPORTS[side].flatMap(([name, candidates]) => {
      const file = candidates.find(one => existsSync(join(folder, one)));
      return file ? [`export { ${NAMED[name]} as ${name} } from './${file.replace(/\.tsx?$/, '')}';`] : [];
    });
    await build({
      stdin: { contents: lines.join('\n'), resolveDir: folder, loader: 'ts', sourcefile: `${side}.ts` },
      bundle: true,
      format: 'esm',
      platform: side === 'client' ? 'browser' : 'node',
      target: 'es2022',
      jsx: 'automatic',
      jsxImportSource: 'preact',
      outfile: join(into, `${side}.js`),
      plugins: [lend(resolve(folder), new Set(lent[side]))],
      logLevel: 'silent',
    });
    files[side] = `${side}.js`;
  }
  /* the styles of its views, as the page gathers them of every tool */
  const styles = existsSync(join(folder, 'client'))
    ? readdirSync(join(folder, 'client'))
        .filter(one => one.endsWith('.css'))
        .sort()
        .map(one => readFileSync(join(folder, 'client', one), 'utf8'))
    : [];
  if (styles.length) {
    writeFileSync(join(into, 'style.css'), styles.join('\n'));
    files.style = 'style.css';
  }
  /* the tools it depends on, as its kind.ts says, which Plicea holds to the versions it runs before it runs this one */
  const needs = needsIn(statementOf(folder));
  writeFileSync(
    join(into, 'tool.json'),
    JSON.stringify({ tool, version, plicea, ...files, ...(needs.length ? { needs } : {}) }, null, 2) + '\n',
  );
  return into;
}

if (process.argv[1]?.endsWith('tool-package.mjs')) {
  const given = process.argv.slice(2);
  const option = name => {
    const at = given.indexOf(name);
    return at >= 0 ? given[at + 1] : undefined;
  };
  const folder = given.find((one, at) => !one.startsWith('--') && !given[at - 1]?.startsWith('--'));
  const version = option('--version');
  const out = option('--out');
  if (!folder || !version || !out) {
    console.error('node scripts/tool-package.mjs <folder of the tool> --version <version> --out <folder>');
    process.exit(2);
  }
  let plicea = 'dev';
  try {
    plicea = JSON.parse(readFileSync('package.json', 'utf8')).version ?? 'dev';
  } catch {
    /* a Plicea without a version of its own is dev */
  }
  console.log(await packageTool(resolve(folder), version, resolve(out), { plicea }));
}
