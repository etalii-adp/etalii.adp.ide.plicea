/* How the git of this computer ends a time in UTC in `%aI`: git 2.43 prints "+00:00", git 2.56 prints "Z". The
   browser's git is told the same, so that its answers can be compared with git's. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* How git writes UTC in its dates on this computer. */
export function utcOfGit(): 'Z' | '+00:00' {
  const folder = mkdtempSync(join(tmpdir(), 'git-utc-'));
  try {
    const git = (args: string[], input?: string): string =>
      execFileSync('git', args, {
        cwd: folder,
        input,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'A',
          GIT_AUTHOR_EMAIL: 'a@example.test',
          GIT_COMMITTER_NAME: 'A',
          GIT_COMMITTER_EMAIL: 'a@example.test',
          GIT_AUTHOR_DATE: '@0 +0000',
          GIT_COMMITTER_DATE: '@0 +0000',
        },
      }).trim();
    git(['init', '--quiet']);
    const tree = git(['hash-object', '-t', 'tree', '-w', '--stdin'], '');
    const commit = git(['commit-tree', tree, '-m', 'x']);
    return git(['log', '-1', '--format=%aI', commit]).endsWith('Z') ? 'Z' : '+00:00';
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
