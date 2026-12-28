/* The history of the Git repository an item is in, as a tool's service reads it (ToolServiceHost.repository): asked of
   git() alone, so that it is the program's git on a computer and the browser's in the online version. A link is the
   repository it leads to, as is what is under it; everything else is in the project's own. */
import { ChangeState } from '../../../storage/gen/adp/storage/v1/git_pb';
import { git } from '../../../git/program/answers';
import type { ToolRepository, ToolRepositoryChange } from '../../../platform/service/tool-service';
import { Refused } from '../../../storage/backend';
import type { Node } from '../nodes';
import type { Opened } from '../stores/opened';

/* what a file came to in a commit, in the words of a tool: a link that became a file is changed as any other is */
const changeOf = (state: ChangeState): 'added' | 'modified' | 'deleted' =>
  state === ChangeState.ADDED ? 'added' : state === ChangeState.DELETED ? 'deleted' : 'modified';

/* the folder git is asked in for an item, and the folder of the repository its history is read of */
function placeOf(project: Pick<Opened, 'disk' | 'git'>, node: Node): { folder: string; within: string } {
  const link = node.linked?.followed ? node : node.via;
  const followed = link?.linked?.followed;
  return followed
    ? { folder: followed.tree, within: followed.root }
    : { folder: project.git.repository, within: project.git.root };
}

/** The history of the repository an item of a project is in. */
export async function repositoryOf(project: Pick<Opened, 'disk' | 'git'>, node: Node): Promise<ToolRepository> {
  const { folder, within } = placeOf(project, node);
  const [last] = await git()
    .log(folder, 1, 0, 'HEAD', '')
    .catch(() => []);
  if (!last) {
    throw new Refused('not-found', 'There is no commit here yet, so there is no history to show.');
  }
  const own = (path: string): string => (within ? path.slice(within.length + 1) : path);
  return {
    head: last.hash,
    within,
    commits: async () => (await git().timeline(folder, last.hash, within)).reverse(),
    changes: async (hashes, sized = true) => {
      if (!hashes.length) {
        return [];
      }
      const changes = await git().changes(folder, hashes, within);
      const blobs = sized ? [...new Set(changes.flatMap(one => one.files.map(file => file.blob)))].filter(Boolean) : [];
      const sizes = await sizesOf(folder, blobs);
      return changes.map(({ hash, author, subject, files }): ToolRepositoryChange => ({
        hash,
        author,
        subject,
        files: files.map(file => ({
          path: own(file.path),
          change: changeOf(file.state),
          size: sizes.get(file.blob) ?? 0,
        })),
      }));
    },
    files: async moment => {
      const hash = moment === undefined ? last.hash : await git().stoodAt(folder, last.hash, moment);
      const files = hash ? await git().tree(folder, hash, within) : [];
      const sizes = await sizesOf(folder, [...new Set(files.map(file => file.blob))]);
      return files.map(file => ({ path: own(file.path), size: sizes.get(file.blob) ?? 0 }));
    },
  };
}

/* how large objects are, by their names */
async function sizesOf(folder: string, blobs: readonly string[]): Promise<ReadonlyMap<string, number>> {
  const sizes = blobs.length ? await git().sizes(folder, blobs) : [];
  return new Map(blobs.map((blob, at) => [blob, sizes[at] ?? 0]));
}
