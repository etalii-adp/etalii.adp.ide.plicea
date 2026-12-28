/* The branches, tags and remotes the Git window lists, and which are folded. */
import { type State, own, project, state, update as updateState } from '../reach';
import { type ComponentChild, h } from 'preact';
import type { IncomingRow, RefRow } from '../git-shared';
import { inFull, plural, whenOf } from '../../../../../../core/storage/text';
import { UpdateInfo } from '../git.tsx';
import type { Commit } from '../../../../../../core/client/portal/tool/kit';
import { inFolders } from '../branches/refs';
import { fieldsOf } from '../../../../../../core/platform/fields';

/* The log's filters as the window's state has them now. A write takes the place of state.git with a copy that has it,
   so a handler that was drawn before another change still writes to what the state is. */
/* oxlint-disable-next-line typescript/consistent-type-assertions -- every member is answered by the handler below; the target is never read */
export const filters = new Proxy({} as State['git'], {
  get: (_, key) => state.git[key as keyof State['git']],
  set: (_, key, value) => {
    updateState('git', kept => void (fieldsOf(kept)[key as string] = value));
    return true;
  },
});

/* the ages the log can be kept to, in days */
export const DAYS: ReadonlyArray<readonly [days: number | null, label: string]> = [
  [null, 'Any time'],
  [1, 'Last 24 hours'],
  [7, 'Last 7 days'],
];
/* what the Git tool window keeps for itself beside the window's state: the tab, the comparison, what was read of a
   commit; the part that draws it reads it */
export const mine = own();

/* what the log calls the project's own repository where it has linked ones beside it */
export const OWN = 'This project';
/* what it calls all of them together */
export const ALL = 'All';
/* The colour of each repository in the log of all of them, by its place among them: the project's own is the first.
   The stripe on a commit says the repository's name once it is clicked, as a JetBrains IDE's does. */
export const ROOT_COLOURS = ['purple', 'teal', 'yellow', 'orange', 'green', 'blue'];

export const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
export const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/* "Update Info": the commits the last update brought in, and the files that are another since */
export function updateInfo(now: Date): ComponentChild {
  const info = project.git.updateInfo;
  if (!info) {
    return null;
  }
  const rows: IncomingRow[] = info.commits.map(commit => ({
    hash: commit.hash,
    message: commit.message,
    author: commit.author,
    when: whenOf(commit.at, now),
    inFull: inFull(commit.at),
  }));
  return h(UpdateInfo, {
    summary: `${plural(info.files.length, 'file')} updated in ${plural(info.commits.length, 'commit')}`,
    rows,
    files: info.files.map(file => ({ name: nameOf(file.path), folder: folderOf(file.path), vcs: file.vcs })),
  });
}

/* how many branches the details of a commit name before they say how many more there are */
export const BRANCHES_SAID = 4;
/* how near the end of the commits that are read the list is scrolled before the next ones are read, in pixels */
export const NEAR_THE_END = 400;
/* what the details of a commit show before it is read by itself: what the log has of it */
export type Listed = Pick<Commit, 'hash' | 'message' | 'author' | 'committer' | 'at'> &
  Partial<Pick<Commit, 'touched'>>;
/* the folders of branches that are closed, each by its heading and its name, and how wide the branches and the
   details of a commit are: of this window, for as long as it is open */
const closed = new Set<string>();
/* a folder of branches is closed */
export const closesFolder = (key: string): void => void closed.add(key);
/* a folder of branches is open; whether it was closed */
export const opensFolder = (key: string): boolean => closed.delete(key);
export const sizes = { branches: 230, details: 270 };

/* How far a local branch is from the one it follows, as the title bar draws it: the commits to take in and to push.
   The branch that is checked out says that it is in sync where it is neither. */
function syncRow(far: { behind: number; ahead: number }, current: boolean): Pick<RefRow, 'behind' | 'ahead' | 'note'> {
  if (far.behind || far.ahead) {
    return { behind: far.behind, ahead: far.ahead };
  }
  return current ? { note: 'in sync' } : {};
}

/* The branches or the tags under the folders their names have. The branch that is checked out says how far it is
   from the one it follows, and another one does where it is not where that one is. */
export function refRows(kind: string, icon = 'branch'): RefRow[] {
  const git = project.git;
  const log = filters;
  return inFolders<RefRow>(
    kind,
    git.refs.filter(ref => ref.kind === kind),
    (ref, depth, label) => ({
      name: ref.name,
      kind,
      label,
      icon,
      depth,
      current: ref.name === git.branch,
      selected: log.branch === ref.name,
      ...(kind === 'local' ? syncRow(ref.name === git.branch ? git : ref, ref.name === git.branch) : {}),
    }),
    (key, label, depth) => ({
      name: key,
      label,
      icon: 'folder',
      depth,
      folder: true,
      open: !closed.has(key),
      current: false,
      selected: false,
    }),
    /* what is in a folder that is closed does not show: a folder is named by its heading and the folders it is in */
  ).filter(row => {
    const key = row.folder ? row.name : `${kind}/${row.name}`;
    return ![...closed].some(folder => key.startsWith(folder + '/'));
  });
}
