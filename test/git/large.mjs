/* A project that is large (SC-013): one folder with ten thousand files, each an element of its level, in a repository
   with ten thousand commits. As a program it writes the project into a folder and commits it on top of that history:
   node test/git/large.mjs <folder>. It is made by this script each time, and is not kept in the repository. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

export const FILES = 10000;
export const COMMITS = 10000;
/* the level that holds them, and the names of the first and the last of them */
export const LEVEL = 'Many';
export const nameOf = number => `Note ${String(number).padStart(5, '0')}`;
export const fileOf = number => `note-${String(number).padStart(5, '0')}.md`;
const idOf = number => `note${String(number).padStart(21, '0')}`;

/* Commits with nothing in them, a second apart and the last of them a second ago, on a branch that has none yet. git
   reads them from one stream, which takes a second or two where a commit at a time takes minutes. */
function history(folder, count) {
  const first = Math.floor(Date.now() / 1000) - count - 1;
  let stream = '';
  for (let step = 1; step <= count; step++) {
    const who = `A test <test@example.test> ${first + step} +0000`;
    const message = `Step ${step}`;
    stream += `commit refs/heads/main\nauthor ${who}\ncommitter ${who}\ndata ${Buffer.byteLength(message)}\n${message}\n\n`;
  }
  execFileSync('git', ['fast-import', '--quiet'], { cwd: folder, input: stream });
}

/* conflict names one of the files to hold a conflict that is not resolved: what is wrong in a file of a large project
   is found after the project shows. commits is how many commits the repository has, of which the last has the
   files. */
export async function makeLarge(folder, files = FILES, conflict = 0, commits = 1) {
  const many = join(folder, 'many');
  await mkdir(many, { recursive: true });
  await writeFile(
    join(folder, '.adp'),
    'id: large00000000000000000000\nname: "Large"\nkind: adp/structure-solution@0.0.1\nchildren:\n  - { id: many000000000000000000000, folder: many }\n',
  );
  const entries = [];
  for (let number = 1; number <= files; number++) {
    entries.push(
      `  - { id: ${idOf(number)}, file: ${fileOf(number)}, name: "${nameOf(number)}", kind: adp/document-markdown@0.0.1 }`,
    );
    await writeFile(
      join(many, fileOf(number)),
      `# ${nameOf(number)}\n` + (number === conflict ? '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> theirs\n' : ''),
    );
  }
  await writeFile(
    join(many, '.adp'),
    `id: many000000000000000000000\nname: "${LEVEL}"\nkind: adp/structure-group@0.0.1\nchildren:\n${entries.join('\n')}\n`,
  );
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', ...args], {
      cwd: folder,
      encoding: 'utf8',
    });
  git('init', '--quiet', '--initial-branch=main');
  if (commits > 1) {
    history(folder, commits - 1);
  }
  git('add', '.');
  git('commit', '--quiet', '-m', `${files} files in one folder`);
  return { folder, git };
}

/* run as a program, and not as a part of a test */
if (basename(process.argv[1] ?? '') === 'large.mjs') {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node test/git/large.mjs <folder>');
    process.exit(2);
  }
  await makeLarge(folder, FILES, 0, COMMITS);
  console.log(`${FILES} files in ${join(folder, 'many')}, in a repository with ${COMMITS} commits`);
}
