/* The texts of a package of npm that are read and never run, as the declarations of a language a compiler is handed: an
   import of package-texts:<package>/<folder>/<names>, where * in the names is any part of a name, holds each file by its
   path from the folder. A bundle holds the texts themselves, each named as the package's file it is, so that the list
   of open-source software has the package; a unit test reads them when it first asks, so that the bundles of all the
   others hold none. */
import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { textOrder } from './order.mjs';

const PREFIX = 'package-texts:';
const named = path => JSON.stringify(path.split(sep).join('/'));

/* the files an import names, by their paths from its folder */
function filesOf(root, asked) {
  const folder = join(root, 'node_modules', dirname(asked));
  if (!existsSync(folder)) {
    throw new Error(`${PREFIX}${asked} names no package that is installed`);
  }
  const names = new RegExp(
    `^${basename(asked)
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replaceAll('*', '[^/]*')}$`,
  );
  const files = readdirSync(folder, { withFileTypes: true })
    .filter(one => one.isFile() && names.test(one.name))
    .map(one => one.name)
    .sort(textOrder);
  if (!files.length) {
    throw new Error(`${PREFIX}${asked} names no file`);
  }
  return { folder, files };
}

/** The plugin of esbuild that makes them; with later, they are read where the bundle runs. */
export function packageTexts({ root = process.cwd(), later = false } = {}) {
  return {
    name: 'package-texts',
    setup(on) {
      on.onResolve({ filter: /^package-texts:/ }, args => ({
        path: args.path.slice(PREFIX.length),
        namespace: 'package-texts',
      }));
      on.onLoad({ filter: /.*/, namespace: 'package-texts' }, args => {
        const { folder, files } = filesOf(root, args.path);
        const lines = later
          ? [
              `import { readFileSync } from 'node:fs';`,
              `export const texts = Object.fromEntries(${JSON.stringify(files)}.map(name => [name, readFileSync(${named(folder + sep)} + name, 'utf8')]));`,
            ]
          : [
              ...files.map((name, at) => `import text_${at} from ${named(join(folder, name))} with { type: 'text' };`),
              `export const texts = { ${files.map((name, at) => `${JSON.stringify(name)}: text_${at}`).join(', ')} };`,
            ];
        return { contents: lines.join('\n'), resolveDir: root, loader: 'js' };
      });
    },
  };
}
