/* Repositories for the tests of git (FR-028, SC-008): a small project in a clone that follows a bare remote, with a
   clone of that remote somebody else works in, and the same project in a repository whose branches conflict. As a
   program it makes both in a folder: node test/git/make.mjs <folder>. They are made by this script each time, and
   are not kept in the repository. */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

const MD = 'kind: adp/document-markdown@0.0.1';
const id = name => name.padEnd(25, '0');
/* the paths of its documents, which a test changes */
export const GUIDE = 'docs/guide.md';
export const PLAN = 'docs/plan.md';
export const NOTES = 'notes.md';
/* a document with lines enough that a change at its start and one at its end are two changes */
const lines = title => [`# ${title}`, '', 'One.', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.', 'Seven.', ''].join('\n');
/* the project: a solution with a level of two documents and a note beside it */
export const PROJECT = {
  '.adp':
    `id: ${id('shop')}\nname: "Shop"\nkind: adp/structure-solution@0.0.1\nchildren:\n` +
    `  - { id: ${id('docs')}, folder: docs }\n  - { id: ${id('notes')}, file: notes.md, name: "Notes", ${MD} }\n`,
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  [NOTES]: lines('Notes'),
  'docs/.adp':
    `id: ${id('docs')}\nname: "Docs"\nkind: adp/structure-area@0.0.1\nchildren:\n` +
    `  - { id: ${id('guide')}, file: guide.md, name: "Guide", ${MD} }\n` +
    `  - { id: ${id('plan')}, file: plan.md, name: "Plan", ${MD} }\n`,
  [GUIDE]: lines('Guide'),
  [PLAN]: lines('Plan'),
};

/* git in a folder as somebody types it in a terminal, with the lines of their system left as they are */
const gitIn =
  folder =>
  (...args) =>
    execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: folder, encoding: 'utf8' });
/* a folder with git in it, a file of it read and written, and a commit of a file by the person the clone is of */
function working(folder) {
  const git = gitIn(folder);
  const text = path => readFile(join(folder, path), 'utf8');
  const write = async (path, content) => {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  };
  const committed = async (path, content, message) => {
    await write(path, content);
    git('add', '--', path);
    git('commit', '--quiet', '-m', message);
  };
  return { folder, git, text, write, committed };
}
/* a repository with the project committed in it on main, by a person the clone names */
async function started(folder, person) {
  const made = working(folder);
  for (const [path, content] of Object.entries(PROJECT)) {
    await made.write(path, content);
  }
  made.git('init', '--quiet', '--initial-branch=main');
  made.git('config', 'user.name', person);
  made.git('config', 'user.email', `${person.toLowerCase().replace(/\W+/g, '.')}@example.test`);
  made.git('add', '.');
  made.git('commit', '--quiet', '-m', 'The project as it starts');
  return made;
}

/* A clone that follows a bare remote, and a clone of that remote somebody else works in. The remote has a branch more,
   features/theirs, with a commit main has not. pushed commits a file in their clone, on top of what the remote has,
   and pushes it. */
export async function makeWithRemote(folder, person = 'Dana Lee', other = 'Priya Nair') {
  const clone = await started(join(folder, 'clone'), person);
  const remote = join(folder, 'remote.git');
  clone.git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  clone.git('remote', 'add', 'origin', remote);
  clone.git('-c', 'push.negotiate=false', 'push', '--quiet', '--set-upstream', 'origin', 'main');
  clone.git('clone', '--quiet', remote, join(folder, 'other'));
  const theirs = working(join(folder, 'other'));
  theirs.git('config', 'user.name', other);
  theirs.git('config', 'user.email', `${other.toLowerCase().replace(/\W+/g, '.')}@example.test`);
  theirs.git('switch', '--quiet', '-c', 'features/theirs');
  await theirs.committed('docs/theirs.md', '# Theirs\n', 'A page on a branch of theirs');
  theirs.git('push', '--quiet', '--set-upstream', 'origin', 'features/theirs');
  theirs.git('switch', '--quiet', 'main');
  clone.git('fetch', '--quiet');
  const pushed = async (path, content, message) => {
    theirs.git('pull', '--quiet', '--ff-only');
    await theirs.committed(path, content, message);
    theirs.git('push', '--quiet');
  };
  return { clone, remote: gitIn(remote), theirs, pushed };
}

/* A repository whose branch features/theirs cannot be merged into main as it is: both changed the first line of the
   guide, each differently. The branch also changed the end of the plan, which main changed at its start, and has a
   page main has not, so that a merge brings a conflict, a file that merges by itself and a new file. */
export async function makeConflicting(folder, person = 'Dana Lee') {
  const clone = await started(join(folder, 'clone'), person);
  const guide = await clone.text(GUIDE);
  const plan = await clone.text(PLAN);
  clone.git('switch', '--quiet', '-c', 'features/theirs');
  await clone.committed(GUIDE, guide.replace('One.', 'One, as they have it.'), 'The guide as they have it');
  await clone.committed(PLAN, plan.replace('Seven.', 'Seven, as they have it.'), 'The end of the plan');
  await clone.committed('docs/theirs.md', '# Theirs\n', 'A page of theirs');
  clone.git('switch', '--quiet', 'main');
  await clone.committed(GUIDE, guide.replace('One.', 'One, as we have it.'), 'The guide as we have it');
  await clone.committed(PLAN, plan.replace('One.', 'One, as we have it.'), 'The start of the plan');
  return { clone };
}

/* run as a program, and not as a part of a test */
if (basename(process.argv[1] ?? '') === 'make.mjs') {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node test/git/make.mjs <folder>');
    process.exit(2);
  }
  const followed = await makeWithRemote(join(folder, 'with-remote'));
  const conflicting = await makeConflicting(join(folder, 'conflicting'));
  console.log(`A clone that follows a remote: ${followed.clone.folder}`);
  console.log(`Somebody else's clone of that remote: ${followed.theirs.folder}`);
  console.log(`A clone whose branch features/theirs conflicts with main: ${conflicting.clone.folder}`);
}
