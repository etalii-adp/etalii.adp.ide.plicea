/* A repository made by the git of this computer at fixed times, so that its commits are the same on every run: a
   history with a folder, a branch merged back, a tag of each kind, a remote that is one commit ahead, and every kind of
   change: modified, staged and modified again, deleted, added, renamed, untracked and ignored. Both gits are asked the
   same of it (git-answers.test.ts; etalii.adp spec 109, research R4). */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface GitExample {
  top: string;
  repo: string;
  origin: string;
  /* some of its commits, by a name */
  ids: Record<string, string>;
  git: (...args: string[]) => string;
  remove: () => void;
}

/* A repository with an origin and a few commits an hour apart, made in a temporary folder. */
export function gitExample(): GitExample {
  const top = mkdtempSync(join(tmpdir(), 'git-answers-'));
  const repo = join(top, 'repo');
  const origin = join(top, 'origin.git');
  let time = Date.parse('2026-01-01T09:00:00Z') / 1000;
  const git = (...args: string[]): string => {
    time += 3600;
    return execFileSync(
      'git',
      ['-c', 'user.name=A Maker', '-c', 'user.email=maker@example.test', '-c', 'core.autocrlf=false', ...args],
      {
        cwd: repo,
        encoding: 'utf8',
        env: { ...process.env, GIT_AUTHOR_DATE: `${time} +0100`, GIT_COMMITTER_DATE: `${time} +0100` },
      },
    ).trim();
  };
  const write = (path: string, text: string): void => {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const ids: Record<string, string> = {};

  mkdirSync(repo);
  git('init', '--quiet', '--initial-branch=develop');
  write('notes.md', 'one\n');
  write('docs/a.md', 'alpha\n');
  write('old.md', 'moving\n');
  write('gone.md', 'going\n');
  write('.gitignore', 'dist/\n*.log\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'first\n\nwith a body');
  ids.first = git('rev-parse', 'HEAD');
  git('tag', 'v1');
  write('docs/b.md', 'beta\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'second');
  ids.second = git('rev-parse', 'HEAD');
  git('switch', '--quiet', '-c', 'side');
  write('side.md', 'side\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'on the side');
  git('switch', '--quiet', 'develop');
  write('notes.md', 'one\ntwo\n');
  git('commit', '--quiet', '-am', 'third');
  git('merge', '--quiet', '--no-ff', '--no-edit', 'side');
  ids.merge = git('rev-parse', 'HEAD');
  git('tag', '-a', 'v2', '-m', 'version two');
  execFileSync('git', ['clone', '--quiet', '--bare', repo, origin]);
  git('remote', 'add', 'origin', origin);
  git('fetch', '--quiet', 'origin');
  git('branch', '--quiet', '--set-upstream-to=origin/develop', 'develop');
  /* the remote is one commit ahead, and develop one of its own */
  const other = join(top, 'other');
  execFileSync('git', ['clone', '--quiet', origin, other]);
  writeFileSync(join(other, 'theirs.md'), 'theirs\n');
  const theirs = ['-c', 'user.name=B', '-c', 'user.email=b@example.test'];
  execFileSync('git', [...theirs, 'add', '.'], { cwd: other });
  execFileSync('git', [...theirs, 'commit', '--quiet', '-m', 'theirs'], {
    cwd: other,
    env: { ...process.env, GIT_AUTHOR_DATE: `${time + 60} +0000`, GIT_COMMITTER_DATE: `${time + 60} +0000` },
  });
  execFileSync('git', ['push', '--quiet', 'origin', 'develop'], { cwd: other });
  git('fetch', '--quiet', 'origin');
  write('docs/a.md', 'alpha\nmore\n');
  git('commit', '--quiet', '-am', 'fourth');
  /* the changes */
  write('notes.md', 'one\ntwo\nthree\n');
  write('docs/b.md', 'beta\nstaged\n');
  git('add', 'docs/b.md');
  write('docs/b.md', 'beta\nstaged\nand more\n');
  rmSync(join(repo, 'gone.md'));
  write('added.md', 'added\n');
  git('add', 'added.md');
  git('mv', 'old.md', 'docs/moved.md');
  write('loose.md', 'loose\n');
  write('docs/deep/loose.md', 'deep\n');
  write('dist/out.js', 'built\n');
  write('app.log', 'log\n');
  write('docs/x.log', 'log\n');

  return {
    top,
    repo,
    origin,
    ids,
    git,
    remove: () => {
      rmSync(top, { recursive: true, force: true });
    },
  };
}
