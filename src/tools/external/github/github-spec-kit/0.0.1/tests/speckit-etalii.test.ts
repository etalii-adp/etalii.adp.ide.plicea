/* Every feature of etalii.adp, read as the designer reads it, against what is counted from its files (etalii.adp spec
   112, SC-001 and SC-002): from a clone of etalii.adp beside this repository, or the folder ETALII_ADP names. Where
   there is none the test says so and is skipped. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { projectOf, stageOf } from '../client/project';
import { readTasks } from '../client/tasks';
import { nth } from '../../../../../../core/platform/present';

const ROOT = process.env.ETALII_ADP ?? join('..', 'etalii.adp');
const there = existsSync(join(ROOT, 'specs')) && existsSync(join(ROOT, '.specify'));

/* every file under a folder, by its path from the root */
function walk(folder: string, into: string[] = []): string[] {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      walk(path, into);
    } else {
      into.push(relative(ROOT, path).split('\\').join('/'));
    }
  }
  return into;
}

test(
  'every feature of etalii.adp is read with the counts of its files',
  { skip: !there && `no clone of etalii.adp at ${ROOT}` },
  () => {
    const paths = [...walk(join(ROOT, 'specs')), ...walk(join(ROOT, '.specify'))];
    const project = projectOf(paths, '');
    const folders = new Set(
      paths
        .map(path => /^specs\/((?:[^/]+\/)?\d+-[^/]+)\//.exec(path)?.[1])
        .filter((one): one is string => !!one && /(^|\/)\d+-/.test(one)),
    );
    assert.ok(project.constitution);
    assert.equal(project.features.length, folders.size);
    for (const feature of project.features) {
      if (!feature.tasks) {
        assert.notEqual(stageOf(feature, undefined), 'done');
        continue;
      }
      const text = readFileSync(join(ROOT, feature.tasks), 'utf8');
      const lines = text.split('\n').filter(line => /^\s*- \[( |x|X)\] T\d+\b/.test(line));
      const read = readTasks(text);
      assert.equal(read.tasks.length, lines.length, feature.folder);
      assert.equal(
        read.tasks.filter(task => task.done).length,
        lines.filter(line => /^\s*- \[[xX]\]/.test(line)).length,
        feature.folder,
      );
      for (const task of read.tasks) {
        assert.ok(nth(text.split('\n'), task.line).includes(task.written), feature.folder);
      }
    }
  },
);
