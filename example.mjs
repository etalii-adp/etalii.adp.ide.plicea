/* Reads the examples (examples/, each a project as its files) and the YAML files of what the showcase draws around a
   project, and writes them as one module, which the seed (src/storage/backends/_example/index.ts) imports and the type
   check holds against the shapes in shape.ts: node example.mjs. It writes nothing into examples/. */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';

const dir = 'src/storage/backends/_example/';
const examples = 'examples';

/* every YAML file of a folder, by its name without the ending */
async function folderData(folder) {
  const data = {};
  for (const file of (await readdir(folder)).filter(f => f.endsWith('.yaml')).sort()) {
    try {
      data[file.replace(/\.yaml$/, '')] = parse(await readFile(folder + file, 'utf8'), {
        prettyErrors: true,
        strict: true,
        uniqueKeys: true,
      });
    } catch (e) {
      throw new Error(`${folder}${file}: ${e.message}`);
    }
  }
  return data;
}
/* the text of every file under a folder, by its path from there with / between its parts, in the order of the paths;
   a line end is LF whatever the clone's system made of it */
async function filesUnder(folder) {
  const texts = {};
  const paths = (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile())
    .map(entry => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
  for (const path of paths) texts[path] = (await readFile(join(folder, path), 'utf8')).replace(/\r\n/g, '\n');
  return texts;
}
/* The example data: every YAML file of its folder, by its name without the ending, under the name of each folder in it
   (but the one the build writes) the files of that folder, and under examples the text of every file of the
   examples. */
export async function exampleData() {
  const data = await folderData(dir);
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name)))
    if (entry.isDirectory() && entry.name !== 'gen') data[entry.name] = await folderData(dir + entry.name + '/');
  data.examples = await filesUnder(examples);
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await exampleData();
  await mkdir(dir + 'gen', { recursive: true });
  await writeFile(
    dir + 'gen/data.ts',
    `/* Written by example.mjs from the YAML files of this folder. Change those, not this. */\nimport type { Data } from '../shape';\n\nexport const data: Data = ${JSON.stringify(data, null, 1)};\n`,
  );
}
