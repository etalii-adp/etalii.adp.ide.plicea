/* Reads the YAML files of the example data and writes them as one module, which the seed beside them (index.ts) imports
   and the type check holds against the shapes in shape.ts: node example.mjs. */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';

const dir = 'src/storage/backends/_example/';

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
/* The example data: every YAML file of its folder, by its name without the ending, and under the name of each folder
   in it (but the one the build writes) the files of that folder, which are another example. */
export async function exampleData() {
  const data = await folderData(dir);
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name)))
    if (entry.isDirectory() && entry.name !== 'gen') data[entry.name] = await folderData(dir + entry.name + '/');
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
