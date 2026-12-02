/* A project that is large (SC-013): one folder with ten thousand files, each an element of its level. As a program it
   writes the project into a folder and commits it: node test/git/large.mjs <folder>. It is made by this script each
   time, and is not kept in the repository. */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

export const FILES = 10000;
/* the level that holds them, and the names of the first and the last of them */
export const LEVEL = 'Many';
export const nameOf = number => `Note ${String(number).padStart(5, '0')}`;
export const fileOf = number => `note-${String(number).padStart(5, '0')}.md`;
const idOf = number => `note${String(number).padStart(21, '0')}`;

/* conflict names one of the files to hold a conflict that is not resolved: what is wrong in a file of a large project
   is found after the project shows */
export async function makeLarge(folder, files = FILES, conflict = 0) {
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
  await makeLarge(folder);
  console.log(`${FILES} files in ${join(folder, 'many')}`);
}
