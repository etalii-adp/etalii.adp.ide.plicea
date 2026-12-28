/* Writes what the pages and the worker carry of the YAML files beside the examples (examples/source/), into
   src/core/service/example/gen/:
   the hosting services the wizard offers, the projects the examples' workspace lists, what the example environment
   and agent say, and the first window: node scripts/example.mjs. And makes the example archive for the build. It writes
   nothing into examples/. */
import { build } from 'esbuild';
import * as fs from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText, writeText } from './files.mjs';
import { parse } from 'yaml';
import { ownFiles } from './own-files.mjs';
import { textOrder } from './order.mjs';

/* what is said around the examples, and where what is carried of it is written */
const dir = 'examples/source/';
const written = 'src/core/service/example/gen/';
const examples = 'examples';

/* every YAML file of a folder, by its name without the ending */
async function folderData(folder) {
  const data = {};
  for (const file of (await readdir(folder)).filter(f => f.endsWith('.yaml')).sort(textOrder)) {
    try {
      data[file.replace(/\.yaml$/, '')] = parse(await readText(folder + file), {
        prettyErrors: true,
        strict: true,
        uniqueKeys: true,
      });
    } catch (e) {
      throw new Error(`${folder}${file}: ${e.message}`, { cause: e });
    }
  }
  return data;
}

/* The example archive (etalii.adp spec 109, src/core/service/examples-archive.ts): the examples as a git repository with
   its remote beside it, as examples/history.yaml says their history, in one file a worker writes into its file
   system. It is made in a folder of its own on this computer, which is taken away again; names, addresses and times
   are the history's, so the same files give the same bytes. */
export async function examplesArchive() {
  const outfile = join('node_modules', '.cache', 'adp-hosted', `examples-archive-${process.pid}.mjs`);
  await build({
    stdin: {
      contents: `export { pack } from './src/core/service/examples-archive';
export { makeExamples, readHistory, REPOSITORY, REMOTES } from './src/core/service/examples-history';`,
      resolveDir: '.',
      loader: 'ts',
    },
    outfile,
    bundle: true,
    packages: 'external',
    format: 'esm',
    platform: 'node',
    target: 'node22',
    logLevel: 'warning',
  });
  const made = await mkdtemp(join(tmpdir(), 'plicea-examples-'));
  try {
    const { pack, makeExamples, readHistory, REPOSITORY, REMOTES } = await import(pathToFileURL(outfile).href);
    const history = readHistory(
      await readText(join(examples, 'history.yaml')),
      JSON.parse(await readText(join(examples, 'history.schema.json'))),
    );
    const files = new Map();
    for (const path of await ownFiles(examples)) {
      files.set(path, new Uint8Array(await readFile(join(examples, path))));
    }
    const at = made.replaceAll('\\', '/');
    await makeExamples(fs, history, files, at);
    return await pack(fs, [REPOSITORY, REMOTES], at);
  } finally {
    await rm(outfile, { force: true });
    await rm(made, { recursive: true, force: true });
  }
}

/* What is said around the examples: every YAML file of its folder, by its name without the ending. */
export const exampleData = () => folderData(dir);

/* What names the examples: the people of their history, and the text of every .adp among their files, by its path. */
export async function exampleNamed() {
  const history = parse(await readText(join(examples, 'history.yaml')));
  const settings = {};
  for (const path of await ownFiles(examples)) {
    if (path === '.adp' || path.endsWith('/.adp')) {
      settings[path] = (await readText(join(examples, path))).replace(/\r\n/g, '\n');
    }
  }
  return { people: Object.keys(history.people ?? {}), settings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await exampleData();
  const gen = written;
  await rm(gen, { recursive: true, force: true });
  await mkdir(gen, { recursive: true });
  /* the hosting services are the product's, offered by the wizard of every backend */
  await writeText(
    gen + 'hosting.ts',
    `/* Written by example.mjs from hosting.yaml. Change that, not this. */\nexport const hosting: { id: string; name: string; asks: string[]; address: string; new: string; token: string; username: string }[] = ${JSON.stringify(data.hosting, null, 1)};\n`,
  );
  /* The projects the examples' workspace lists beside those that open, and the person a page of the examples is. */
  await writeText(
    gen + 'projects.ts',
    `/* Written by example.mjs from workspace.yaml. Change that, not this. */\nexport const listed: { opens: string; closed: string; person: { name: string; email: string; password: string }; projects: { name: string; initials: string; colour: string; path: string; branch: string; about: string; opened: string; asset: boolean }[] } = ${JSON.stringify({ opens: data.workspace.opens, closed: data.workspace.closed, person: { name: data.workspace.user.name, email: data.workspace.user.email, password: data.workspace.password }, projects: data.workspace.projects }, null, 1)};\n`,
  );
  /* What the example parts of the program's service say (etalii.adp spec 109, research R9): the environments and what
     Run starts, and the conversations and words of the agent. The worker carries it where it starts on the examples. */
  await writeText(
    gen + 'parts.ts',
    `/* Written by example.mjs from status.yaml, workspace.yaml and agent.yaml. Change those, not this. */\nimport type { Data } from '../shape';\n\nexport const parts: { environment: string; environments: Data['status']['environments']; defaultRun: string; problems: Data['status']['problems']; answerMs: number; conversations: Data['agent']['conversations'] } = ${JSON.stringify({ environment: data.workspace.environment, environments: data.status.environments, defaultRun: data.status.defaultRun, problems: data.status.problems, answerMs: data.workspace.answerMs, conversations: data.agent.conversations }, null, 1)};\n`,
  );
  /* the window as the project that opens shows it the first time, by the names of its items (etalii.adp spec 105,
     FR-003) */
  await writeText(
    gen + 'window.ts',
    `/* Written by example.mjs from workbench.yaml. Change that file, not this. */\nimport type { Data } from '../shape';\n\nexport const FIRST_WINDOW: Data['workbench'] = ${JSON.stringify(data.workbench, null, 1)};\n`,
  );
}
