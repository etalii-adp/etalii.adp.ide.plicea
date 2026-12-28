/* The commit that last changed each line of a file, as `git blame` says it: the lines of the file at a commit are
   passed back from a commit to its parents for as long as a parent has them, and a line no parent has is the commit's
   own. A line a merge brings is the parent's it came from; a file that was moved is not followed, as git does not
   without being asked. */
import type { LineRead } from '../port';
import { linesOf } from '../diff/three-way';
import { linesWere } from '../diff/lines';
import { refuse, short, type Answering, type Commit } from './repository';
import type { Repository } from './repository/repository-class';
import git from 'isomorphic-git';
import { leading, nth, present } from '../../platform/present';
import { ignored } from '../../log';

/* the lines of a commit's text that are still to be given a commit: where each is in the text that was asked for */
interface Pending {
  lines: string[];
  /* for each line of this commit's text, the line of the text asked for it is, where it is one still to be given */
  to: Array<number | undefined>;
}

/* How the browser's git answers blame: who last changed each line of a file. */
export function blame(r: Repository): Answering {
  const { at, shallowOf, commitOf, commitNamed } = r;

  /* the text of a file at a commit, or nothing where the commit has no such file */
  const textAt = async (dir: string, oid: string, file: string): Promise<string | undefined> =>
    git
      .readBlob({ ...at(dir), oid, filepath: file })
      .then(({ blob }) => new TextDecoder().decode(blob))
      .catch(ignored('git/blame'));

  return {
    blame: async (dir, [rev, file]) => {
      const start = await commitNamed(dir, String(rev));
      const path = String(file).replace(/^\.\//, '');
      const text = await textAt(dir, start, path);
      if (text === undefined) {
        return refuse(`fatal: no such path '${path}' in ${String(rev)}`);
      }
      const lines = linesOf(text);
      const given: Array<LineRead | undefined> = new Array<LineRead | undefined>(lines.length).fill(undefined);
      const shallow = await shallowOf(dir);
      const said = new Map<string, LineRead>();
      const readOf = (commit: Commit): LineRead => {
        let read = said.get(commit.oid);
        if (!read) {
          said.set(
            commit.oid,
            (read = {
              hash: commit.oid,
              author: commit.author.name,
              at: new Date(commit.author.timestamp * 1000).toISOString(),
              message: nth(commit.message.split('\n', 1), 0),
            }),
          );
        }
        return read;
      };
      /* the commits still to be asked, the newest first, each with the lines it is asked for */
      const waiting = new Map<string, Pending>();
      const commits = new Map<string, Commit>();
      waiting.set(start, { lines, to: lines.map((_, at) => at) });
      commits.set(start, await commitOf(dir, start, shallow));
      while (waiting.size) {
        const [oid] = leading(
          [...waiting.keys()].sort(
            (a, b) =>
              present(commits.get(b), 'commits.get(b)').committer.timestamp -
              present(commits.get(a), 'commits.get(a)').committer.timestamp,
          ),
          1,
        );
        const pending = present(waiting.get(oid), 'waiting.get(oid)');
        waiting.delete(oid);
        const commit = present(commits.get(oid), 'commits.get(oid)');
        for (const parent of commit.parents) {
          if (pending.to.every(to => to === undefined)) {
            break;
          }
          const before = await textAt(dir, parent, path);
          if (before === undefined) {
            continue;
          }
          const old = linesOf(before);
          const was = linesWere(old, pending.lines, Number.POSITIVE_INFINITY).map((line, at) =>
            line !== undefined && old[line] === pending.lines[at] ? line : undefined,
          );
          const passed = waiting.get(parent) ?? { lines: old, to: new Array<number | undefined>(old.length) };
          for (const [at, line] of was.entries()) {
            const to = pending.to[at];
            if (line === undefined || to === undefined || passed.to[line] !== undefined) {
              continue;
            }
            passed.to[line] = to;
            pending.to[at] = undefined;
          }
          if (passed.to.some(to => to !== undefined)) {
            waiting.set(parent, passed);
            if (!commits.has(parent)) {
              commits.set(parent, await commitOf(dir, parent, shallow));
            }
          }
        }
        for (const to of pending.to) {
          if (to !== undefined) {
            given[to] = readOf(commit);
          }
        }
      }
      return given.map(read => read ?? { hash: short(start), author: '', at: '', message: '' });
    },
  };
}
