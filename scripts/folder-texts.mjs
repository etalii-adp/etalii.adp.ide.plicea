/* The files of a folder of a tool that are read and never run, as the templates of the New Project wizard: an import of
   folder-texts:<folder>, from the folder of the module that imports it, holds each file by its path from that folder, without the
   .txt each is kept with. A bundle holds the texts themselves; with later, as for the unit tests, they are read where the
   bundle runs, so that the bundles of all the tests hold none. */
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { textOrder } from './order.mjs';

const PREFIX = 'folder-texts:';
const ENDING = '.txt';
const posix = path => path.split(sep).join('/');

/* the files of a folder and of those in it, by their paths from it */
function filesIn(folder) {
  if (!existsSync(folder)) {
    throw new Error(`${PREFIX} there is no folder ${folder}`);
  }
  const files = readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter(one => one.isFile())
    .map(one => posix(join(one.parentPath, one.name)).slice(posix(folder).length + 1));
  const other = files.find(file => !file.endsWith(ENDING));
  if (other) {
    throw new Error(`${folder} holds ${other}, which does not end in ${ENDING}`);
  }
  return files.sort(textOrder);
}

/** The plugin of esbuild that makes them; with later, they are read where the bundle runs, and with none it holds none, as
    the code of the pages, which makes no project of them. */
export function folderTexts({ later = false, none = false } = {}) {
  return {
    name: 'folder-texts',
    setup(on) {
      on.onResolve({ filter: /^folder-texts:/ }, args => ({
        path: resolve(args.resolveDir, args.path.slice(PREFIX.length)),
        namespace: 'folder-texts',
      }));
      on.onLoad({ filter: /.*/, namespace: 'folder-texts' }, args => {
        const files = filesIn(args.path);
        if (none) {
          return { contents: 'export const texts = {};', loader: 'js' };
        }
        const at = JSON.stringify(posix(args.path) + '/');
        const names = files.map(file => file.slice(0, -ENDING.length));
        const lines = later
          ? [
              `import { readFileSync } from 'node:fs';`,
              /* a file of Windows' own line ends is the same template */
              `export const texts = Object.fromEntries(${JSON.stringify(names)}.map(name => [name, readFileSync(${at} + name + '${ENDING}', 'utf8').replaceAll('\\r\\n', '\\n')]));`,
            ]
          : [
              ...files.map(
                (file, i) =>
                  `import text_${i} from ${JSON.stringify(posix(join(args.path, file)))} with { type: 'text' };`,
              ),
              `export const texts = Object.fromEntries([${names.map((name, i) => `[${JSON.stringify(name)}, text_${i}]`).join(', ')}].map(([name, text]) => [name, text.replaceAll('\\r\\n', '\\n')]));`,
            ];
        return { contents: lines.join('\n'), resolveDir: args.path, loader: 'js' };
      });
    },
  };
}
