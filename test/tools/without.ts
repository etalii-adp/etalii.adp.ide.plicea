/* What test/tools/run-without.mjs runs, bundled: the program's service on the examples in a folder of its own, a
   project of every recipe of every size of the New Project wizard, and every example opened, with every level
   expanded and every document read. Whatever the program, the storage or a page logs as an error is collected, and so is a warning (a kind that is asked for and not in the build is left out with one); the
   run fails with those, so a tool that is taken away and still asked for somewhere shows here rather than in use. */
import '../unit/tools-given';
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { exampleArchive, exampleServer } from '../unit/example-server';
import { logsTo, type LogRecord } from '../../src/core/log';
import type { Item } from '../../src/core/storage';
import type { Storage } from '../../src/core/storage';

const errors: string[] = [];
logsTo((record: LogRecord) => {
  if (record.level === 'error' || record.level === 'warn') {
    errors.push(`[${record.where}] ${record.words}${record.about ? ` ${JSON.stringify(record.about)}` : ''}`);
  }
}, 'warn');
process.on('unhandledRejection', reason =>
  errors.push(`unhandled: ${String((reason as Error | undefined)?.stack ?? reason)}`),
);

async function walk(storage: Storage, projectId: string, what: string): Promise<number> {
  let project;
  try {
    project = await storage.open(projectId);
  } catch (e) {
    /* a project of the examples that is not on this computer is not opened */
    if ((e as { code?: string }).code === 'unavailable') {
      return 0;
    }
    errors.push(`${what}: ${String((e as Error | undefined)?.stack ?? e)}`);
    return 0;
  }
  const holder = {};
  let read = 0;
  const visit = async (level: Item): Promise<void> => {
    for (const child of level.children ?? []) {
      project.content.doc(child);
      read++;
      if (child.children) {
        await project.solution.expand(child, holder);
        await visit(child);
      }
    }
  };
  try {
    const root = [...project.solution.all()][0];
    if (!root) {
      throw new Error(`${what} shows nothing`);
    }
    await project.solution.expand(root, holder);
    await visit(root);
    await project.content.settled();
  } catch (e) {
    errors.push(`${what}: ${String((e as Error | undefined)?.stack ?? e)}`);
  } finally {
    project.solution.release(holder);
  }
  return read;
}

/* The archive of the examples knows no tool, so removable.mjs has it made once for every tool it takes away, in the
   file EXAMPLES_ARCHIVE names: whoever finds none makes it, whole before it has that name, as several run at once. */
async function sharedArchive(file: string): Promise<Uint8Array> {
  if (existsSync(file)) {
    return new Uint8Array(await readFile(file));
  }
  const archive = await exampleArchive();
  await writeFile(`${file}.${process.pid}`, archive);
  await rename(`${file}.${process.pid}`, file);
  return archive;
}
const shared = process.env.EXAMPLES_ARCHIVE;

const server = await exampleServer('examples', shared ? { archive: () => sharedArchive(shared) } : {});
let made = 0;
let items = 0;
try {
  const { storage } = await server.storage('wizard');
  for (const size of storage.catalogue.sizes) {
    const optionIds = storage.catalogue.questionsFor(size.id).flatMap(question => question.options.map(o => o.id));
    const recipeIds = storage.catalogue.recipesFor(size.id, optionIds).map(recipe => recipe.id);
    try {
      const project = await storage.projects.create({ name: `Of ${size.id}`, sizeId: size.id, optionIds, recipeIds });
      made++;
      items += await walk(storage, project.id, `the project of every recipe of ${size.label}`);
    } catch (e) {
      errors.push(`the project of every recipe of ${size.label}: ${String((e as Error | undefined)?.stack ?? e)}`);
    }
  }
  for (const one of storage.catalogue.examples) {
    try {
      const answers = { name: `Copy of ${one.id}`, sizeId: '', optionIds: [], recipeIds: [], exampleId: one.id };
      const project = await storage.projects.create(answers);
      made++;
      items += await walk(storage, project.id, `a copy of the example ${one.name}`);
    } catch (e) {
      errors.push(`a copy of the example ${one.name}: ${String((e as Error | undefined)?.stack ?? e)}`);
    }
  }
  for (const project of storage.projects.list.filter(
    one => !one.name.startsWith('Of ') && !one.name.startsWith('Copy of '),
  )) {
    items += await walk(storage, project.id, `the example project ${project.name}`);
  }
} finally {
  await server.close();
}
for (const one of errors) {
  console.error(one);
}
console.log(`${made} projects made and ${items} items read; ${errors.length} errors logged`);
process.exit(errors.length || !made ? 1 : 0);
