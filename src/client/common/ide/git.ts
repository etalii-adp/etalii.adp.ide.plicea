/* The Git tool window: branch tree, commit graph with filters, commit details, and "Update Info" once an update
   brought something in. With it, "Update Project" and "Push Commits", wherever they are asked for. */
import { Fragment, h, type ComponentChild } from 'preact';
import { $, clamp, draw } from '../dom';
import { follow } from '../drag';
import { copy, dialog, menu, menuAt, toast, type MenuEntry } from '../popups';
import {
  FILES_AT_ONCE,
  personal,
  PUSH_ACTION,
  Refused,
  REJECTED,
  type Commit,
  type CommitDetails,
  type Compared as ComparedWith,
  type FileNamed,
  type GitRef,
  type Outgoing,
  type UpdateWay,
  type Vcs,
  type HostingServiceInfo,
  visitsClone,
} from '../../../storage';
import type { UpdateMethod } from '../../../storage/local';
import { body, show } from './docks';
import { closeHistory, history, historyNamed, openHistory } from './file-history';
import {
  Compared,
  ForceAsk,
  Git,
  GitTabs,
  PushForm,
  RejectedForm,
  ResetAsk,
  UpdateForm,
  UpdateInfo,
  UpdateTab,
  type CommitShown,
  type GitTab,
  type Graph,
  type IncomingRow,
  type MoreTab,
  type OutgoingFolder,
  type RefLabel,
  type RefRow,
} from './git.tsx';
import { byId, linkedRepos } from './model';
import { openDoc } from './open';
import { KEYS } from './keys';
import { inFolders, sync as syncOf } from './refs';
import { repaint, repaintGit } from './repaint';
import { EVERY_ROOT, keep, state } from './state';
import { act, onAction, project, refused, storage } from './storage';
import { RemoteSetup } from '../repository';
import { services } from './remotes';
import { DefineRemote, TokenAsk } from './remotes.tsx';
import { hostOf, PLICEA_REPOSITORY } from '../../../storage/remotes';
import { diffOfCommit, diffWithLocal } from './tools/diff';
import { inFull, plural, whenOf } from '../../../storage/text';

/* the colour of each lane of the graph */
const LANE_COLOURS = ['blue', 'green', 'orange'];
/* the ages the log can be kept to, in days */
const DAYS: readonly (readonly [days: number | null, label: string])[] = [
  [null, 'Any time'],
  [1, 'Last 24 hours'],
  [7, 'Last 7 days'],
];

/* which tab of the tool window shows; "Update Info" is there once an update brought something in, and a comparison
   once a branch was put beside what is checked out */
let tab: GitTab = 'log';
/* what was compared last, until its tab is closed: the other, what was checked out then, and what each has */
let compared: { ref: string; here: string; found: ComparedWith } | null = null;
/* shows a branch, a tag or a commit beside what is checked out, in a tab of its own */
export function showCompared(ref: string, found: ComparedWith): void {
  compared = { ref, here: project.git.branch, found };
  tab = 'compare';
  show('git');
  repaint('git');
}
/* "Show History" of a file: the commits that changed it, in a tab of its own */
export function showHistory(file: FileNamed, name: string): void {
  openHistory(file, name);
  tab = 'history';
  show('git');
  repaint('git');
}
/* shows a commit in the log, by its hash or the start of it, with its details */
export function showCommit(hash: string): void {
  const listed = project.git.commits.find(commit => commit.hash.startsWith(hash) || hash.startsWith(commit.hash));
  /* a commit that is asked for by its hash is one of the project's own repository: the log of a linked one does not
     have it */
  if (state.git.root) state.git.root = EVERY_ROOT;
  state.git.selected = listed?.hash ?? hash;
  state.git.selectedOf = '';
  tab = 'log';
  show('git');
  repaint('git');
}
/* what "Update Project" has chosen when it opens: what was chosen the last time */
let method: UpdateMethod = 'merge';

/* what the log calls the project's own repository where it has linked ones beside it */
const OWN = 'This project';
/* what it calls all of them together */
const ALL = 'All';
/* The colour of each repository in the log of all of them, by its place among them: the project's own is the first.
   The stripe on a commit says the repository's name once it is clicked, as a JetBrains IDE's does. */
const ROOT_COLOURS = ['purple', 'teal', 'yellow', 'orange', 'green', 'blue'];
let rootsNamed = false;
/* shows the log of a linked repository, by the id of its link */
export function showLogOf(root: string): void {
  state.git.root = root;
  state.git.selected = '';
  state.git.selectedOf = '';
  tab = 'log';
  show('git');
  repaint('git');
}
/* "Update" of a linked repository: its remote is asked, and it is read where its branch stands now */
export const updateLinked = (root: string): Promise<boolean> => update('merge', root);

/* Takes in what the remote has, and says what came of it. What came in shows in "Update Info". Says whether it
   updated. root names a linked repository that is updated alone. */
async function update(how: UpdateWay, root = ''): Promise<boolean> {
  const before = project.git.updateInfo;
  const done = await act(project.git.update(how, root));
  if (project.git.updateInfo && project.git.updateInfo !== before) {
    tab = 'update';
    show('git');
  }
  repaintGit();
  return !!done;
}
/* "Reset to the Remote Branch" asks once more, with how many commits that are */
function askReset(): void {
  const { branch, upstream, ahead } = project.git;
  /* a branch that follows none has nothing to be reset to: the storage says so */
  if (!upstream) return void update('reset');
  dialog('Reset to the Remote Branch', h(ResetAsk, { branch, upstream, ahead }), 'Reset', () => void update('reset'));
}
/* "Update Project": asks whether to merge or to rebase, and whether to be asked again */
export function askUpdate(): void {
  dialog(
    'Update Project',
    h(UpdateForm, { how: method }),
    'OK',
    form => {
      method = $<HTMLInputElement>('#up-rebase', form).checked ? 'rebase' : 'merge';
      if ($<HTMLInputElement>('#up-dont', form).checked) personal.set({ update: method });
      void update(method);
    },
    'Cancel',
    { label: 'Reset to the Remote Branch', action: askReset },
  );
}
/* "Update Project…", as the key, the arrow of the window's frame and the menus ask for it: it asks every time until
   "Don't show again" was ticked, and updates as the person's settings say from then on */
export function updateProject(): void {
  const kept = personal.get().update;
  if (kept) void update(kept);
  else askUpdate();
}

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/* the files of commits that go out, folder by folder in the order of their paths; a file that more than one of them
   changed is there once, as the newest of them left it */
function foldersOf(commits: Outgoing['commits']): OutgoingFolder[] {
  const files = new Map<string, Vcs>();
  for (const commit of commits)
    for (const file of commit.files) if (!files.has(file.path)) files.set(file.path, file.vcs);
  const folders = new Map<string, { name: string; vcs: Vcs }[]>();
  for (const [path, vcs] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    /* a file of the project's root folder is under the project's name */
    const folder = folderOf(path) || project.info.name;
    folders.set(folder, [...(folders.get(folder) ?? []), { name: nameOf(path), vcs }]);
  }
  return [...folders].map(([folder, inside]) => ({ folder, files: inside }));
}
/* Sends what is not pushed, and says what came of it. A push the remote rejected because it has more is not said as
   a refusal: "Push Rejected" offers to take that in first and push again. */
async function push(
  force = false,
  define?: { name: string; address: string },
  credential?: { token: string; remember: boolean },
): Promise<void> {
  try {
    toast((await project.git.push(force, define, credential)).message);
  } catch (error) {
    if (error instanceof Refused && error.code === REJECTED && !force) rejected(error.message);
    else refused(error);
  }
  repaint('git', 'commit', 'title', 'status');
}
/* takes in what the remote has, and pushes again where that went through with nothing left to conclude */
async function updateAndPush(how: 'merge' | 'rebase'): Promise<void> {
  if (!(await update(how))) return;
  await project.git.load();
  if (!project.git.operation) await push();
}
/* "Push Rejected": merge or rebase, and push again; with the choice remembered it is not asked again, until the Git
   menu says to */
function rejected(words: string): void {
  const kept = personal.get().pushRejected;
  if (kept) return void updateAndPush(kept);
  const go =
    (how: 'merge' | 'rebase') =>
    (form: HTMLElement): void => {
      if ($<HTMLInputElement>('#pr-remember', form).checked) personal.set({ pushRejected: how });
      void updateAndPush(how);
    };
  dialog('Push Rejected', h(RejectedForm, { words }), 'Merge', go('merge'), 'Cancel', {
    label: 'Rebase',
    action: go('rebase'),
  });
}
/* "Push…": what would go out is read and shown before it goes. "Force Push", under the arrow of "Push", asks once
   more; it is not offered for a branch nobody writes over. */
export function askPush(): void {
  showPush();
}
function showPush(setup?: RemoteSetup, name = 'origin'): void {
  /* where no remote is known yet, git is read again first: one may have been added in a terminal a moment ago */
  const known = project.git.remotes.length ? Promise.resolve() : project.git.load();
  void Promise.all([
    project.git.outgoing(),
    known.then(() => (project.git.remotes.length && !visitsClone() ? [] : services())),
  ]).then(([out, offered]) => {
    /* a repository with no remote is asked where the push goes (FR-015); what was chosen is kept where it is asked again */
    const defining = project.git.remotes.length
      ? null
      : (setup ?? new RemoteSetup(offered, () => project.info.name, offered[0]?.id ?? 'other'));
    const target = `${out.remote}/${out.remoteBranch}`;
    const now = new Date();
    /* the showcase pushes a visitor's own repository with a token of theirs (FR-020); the examples' clone sends
         nothing, so nothing is asked of it */
    const address = project.git.remotes.find(remote => remote.name === out.remote)?.address ?? '';
    const asksToken = visitsClone() && address !== PLICEA_REPOSITORY;
    const service = (): HostingServiceInfo | undefined =>
      defining ? defining.service() : offered.find(one => hostOf(one.address) === hostOf(address));
    const credential = (form: HTMLElement): { token: string; remember: boolean } | undefined =>
      asksToken
        ? {
            token: $<HTMLInputElement>('#push-token', form).value.trim(),
            remember: $<HTMLInputElement>('#push-remember', form).checked,
          }
        : undefined;
    dialog(
      `Push Commits to ${project.info.name}`,
      h(PushForm, {
        define: [
          defining ? h(DefineRemote, { setup: defining, name }) : null,
          asksToken ? h(TokenAsk, { service: service() }) : null,
        ],
        branch: out.branch,
        remote: out.remote,
        remoteBranch: out.remoteBranch,
        isNew: out.newBranch,
        rows: out.commits.map(commit => ({
          hash: commit.hash,
          message: commit.message,
          about: `${commit.hash} · ${commit.author} · ${whenOf(commit.at, now)}`,
        })),
        filesOf: at => foldersOf(at < 0 ? out.commits : [out.commits[at]]),
        count: files => plural(files, 'file'),
      }),
      'Push',
      form => {
        if (!defining) return void push(false, undefined, credential(form));
        const named = $<HTMLInputElement>('#rm-n', form).value.trim();
        const refusal = named ? defining.check() : 'A remote needs a name.';
        if (refusal) {
          toast(refusal);
          return showPush(defining, named);
        }
        void push(false, { name: named, address: defining.address() }, credential(form));
      },
      'Cancel',
      undefined,
      {
        wide: true,
        disabled: !out.commits.length && !out.newBranch,
        more: defining
          ? undefined
          : [
              {
                label: 'Force Push',
                why: out.protectedBranch ? `${out.remoteBranch} is protected` : undefined,
                action: form => {
                  const given = credential(form);
                  dialog(
                    'Force Push',
                    h(ForceAsk, { branch: out.branch, target }),
                    'Force Push',
                    () => void push(true, undefined, given),
                  );
                },
              },
            ],
      },
    );
  }, refused);
}
/* an update that is refused because the branch follows none offers the push, which shows what goes out first */
onAction(PUSH_ACTION, askPush);

/* "Update Info": the commits the last update brought in, and the files that are another since */
function updateInfo(now: Date): ComponentChild {
  const info = project.git.updateInfo;
  if (!info) return null;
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

/* what was compared, as its tab shows it */
function comparison(now: Date): ComponentChild {
  if (!compared) return null;
  const { ref, here, found } = compared;
  const rows = (commits: Outgoing['commits']): IncomingRow[] =>
    commits.map(commit => ({
      hash: commit.hash,
      message: commit.message,
      author: commit.author,
      when: whenOf(commit.at, now),
      inFull: inFull(commit.at),
    }));
  return h(Compared, {
    theirs: rows(found.theirs),
    ours: rows(found.ours),
    onlyTheirs: `Commits that exist only in ${ref}`,
    onlyOurs: `Commits that exist only in ${here}`,
    summary: `${plural(found.files.length, 'file')} differ`,
    files: found.files.map(file => ({ name: nameOf(file.path), folder: folderOf(file.path), vcs: file.vcs })),
    /* a file that differs shows as the other has it beside the file as it is on disk */
    diff: at => {
      const file = found.files[at];
      if (file) diffWithLocal({ path: file.path }, nameOf(file.path), ref);
    },
  });
}

/* how many branches the details of a commit name before they say how many more there are */
const BRANCHES_SAID = 4;
/* how near the end of the commits that are read the list is scrolled before the next ones are read, in pixels */
const NEAR_THE_END = 400;
/* The commit whose details show, as it was read by itself, and what was asked for last: a commit as the repository was
   then, so that it is read again once something moved, and not again where it was refused. A commit that is selected
   and is no longer there is not selected any more. */
let details: CommitDetails | null = null;
let detailsOf = '';
/* the repository that commit is of: nothing for the project's own, and a linked one by the id of its link */
let detailsIn = '';
/* how many files of that commit are asked for: the first ones, and more once somebody asks for more */
let filesOf = '';
let filesAsked = FILES_AT_ONCE;
function readDetails(hash: string, root: string): void {
  /* a commit of a linked repository is another than the one the project's own has by the same hash */
  if (filesOf !== root + hash) {
    filesOf = root + hash;
    filesAsked = FILES_AT_ONCE;
  }
  const asked = `${root}${hash}@${project.git.revision}@${filesAsked}`;
  if (asked === detailsOf) return;
  detailsOf = asked;
  if (details?.hash === hash) details = null;
  void project.git.readCommit(hash, filesAsked, root).then(
    found => {
      if (detailsOf !== asked) return;
      details = found;
      detailsIn = root;
      repaint('git');
    },
    () => {
      if (detailsOf !== asked || state.git.selected !== hash || state.git.selectedOf !== root) return;
      state.git.selected = '';
      state.git.selectedOf = '';
      repaint('git');
    },
  );
}
/* what the details of a commit show before it is read by itself: what the log has of it */
type Listed = Pick<Commit, 'hash' | 'message' | 'author' | 'committer' | 'at'> & Partial<Pick<Commit, 'touched'>>;
/* a commit as its details show it: as it was read by itself, and until then as the log has it */
function shownOf(commit: Listed, root: string, now: Date): CommitShown {
  const read = details?.hash === commit.hash && detailsIn === root ? details : null;
  const [subject, ...rest] = (read?.message ?? commit.message).split('\n');
  const groups: {
    item?: Commit['touched'][number]['item'];
    vcs: Vcs;
    files: CommitShown['groups'][number]['files'][number][];
  }[] = [];
  for (const [at, file] of (read?.files ?? []).entries()) {
    let group = groups.find(one => one.item === file.item);
    if (!group) groups.push((group = { item: file.item, vcs: file.vcs, files: [] }));
    group.files.push({ at, name: nameOf(file.path), folder: folderOf(file.path), vcs: file.vcs });
  }
  const branches = read?.branches ?? [];
  const more = branches.length - BRANCHES_SAID;
  const unlisted = read ? read.fileCount - read.files.length : 0;
  return {
    subject,
    body: rest.join('\n').trim(),
    hash: commit.hash,
    author: commit.author,
    committer: commit.committer,
    when: { words: whenOf(commit.at, now), inFull: inFull(commit.at) },
    branches: branches.length
      ? `In ${plural(branches.length, 'branch', 'branches')}: ` +
        branches.slice(0, BRANCHES_SAID).join(', ') +
        (more > 0 ? ` and ${more} more` : '')
      : '',
    allBranches: branches.join(', '),
    groups: read ? groups : (commit.touched ?? []).map(touched => ({ ...touched, files: [] })),
    moreFiles: unlisted > 0 ? `${unlisted.toLocaleString('en-US')} more ${unlisted === 1 ? 'file' : 'files'}…` : '',
  };
}

/* "Show Diff" of a file of the commit whose details show: what the commit did to it */
function fileDiff(at: number): void {
  const file = details?.files[at];
  if (details && file) diffOfCommit({ path: file.path }, nameOf(file.path), details, file.was, detailsIn);
}
/* what a file of that commit offers */
function fileMenu(at: number, x: number, y: number): void {
  const [commit, file] = [details, details?.files[at]];
  if (!commit || !file) return;
  const [named, name] = [{ path: file.path }, nameOf(file.path)];
  /* a file of a linked repository is read, and is not one of the files that are checked out here */
  const own = !detailsIn;
  menu(
    [
      { label: 'Show Diff', shortcut: KEYS.diff, icon: 'diff', action: () => fileDiff(at) },
      own && { label: 'Compare with Local', action: () => diffWithLocal(named, name, commit.hash) },
      own && '-',
      own && { label: 'Show History', icon: 'clock', action: () => showHistory(named, name) },
    ],
    x,
    y,
  );
}

/* What a commit of the log offers is written where the commands of a branch are known (commits.ts), which reads this
   file: it says here what the log is to open on a commit. */
let offered: (commit: Commit, x: number, y: number) => void = () => undefined;
/* and what a branch or a tag of the branch tree offers (branches.ts) */
let offeredOnRef: (ref: GitRef) => MenuEntry[] = () => [];
export const offerOnBranch = (actions: typeof offeredOnRef): void => {
  offeredOnRef = actions;
};
/* the folders of branches that are closed, each by its heading and its name, and how wide the branches and the
   details of a commit are: of this window, for as long as it is open */
const closed = new Set<string>();
const sizes = { branches: 230, details: 270 };
export const offerOnCommit = (menu: typeof offered): void => {
  offered = menu;
};

export function renderGit(): void {
  const log = state.git;
  const git = project.git;
  const commits = git.commits;
  const now = new Date();
  /* the tabs are there while there is something an update brought in, or something that was compared */
  const info = git.updateInfo;
  const more: MoreTab[] = [];
  if (info)
    more.push({
      id: 'update',
      label: h(UpdateTab, { when: inFull(info.at) }),
      closes: 'Close Update Info',
      close: () => {
        git.forgetUpdate();
        renderGit();
      },
    });
  const historyOf = historyNamed();
  if (historyOf)
    more.push({
      id: 'history',
      label: historyOf,
      closes: 'Close the history',
      close: () => {
        closeHistory();
        renderGit();
      },
    });
  if (compared)
    more.push({
      id: 'compare',
      label: `Compare ${compared.ref} with ${compared.here}`,
      closes: 'Close the comparison',
      close: () => {
        compared = null;
        renderGit();
      },
    });
  if (!more.some(one => one.id === tab)) tab = 'log';
  const tabs = more.length
    ? h(GitTabs, {
        tab,
        more,
        pick: picked => {
          tab = picked;
          renderGit();
        },
      })
    : null;
  if (tab === 'update') return draw(body('git'), h(Fragment, null, tabs, updateInfo(now)));
  if (tab === 'compare') return draw(body('git'), h(Fragment, null, tabs, comparison(now)));
  if (tab === 'history') return draw(body('git'), h(Fragment, null, tabs, history(now)));
  /* a linked repository whose link is gone has no log any more: that of every repository shows */
  const linked = git.linked.find(one => one.id === log.root);
  if (log.root && !linked) log.root = EVERY_ROOT;
  /* Where the project has linked repositories, the log is that of all of them in one list, each commit with the
     repository it is of, until it is kept to one. A branch is one of the project's own repository, and keeps the log
     to that one. */
  const every = !!git.linked.length && log.root === EVERY_ROOT && !log.branch;
  const roots = every ? ['', ...git.linked.map(one => one.id)] : [];
  const letters = Math.max(OWN.length, ...git.linked.map(one => one.name.length));
  /* the storage keeps the log to what the filters say, and the log shows again once it is read so; of a linked
     repository it is the log of what its link follows */
  const kept = git.keepLogTo({
    root: linked ? linked.id : '',
    every,
    branch: linked ? '' : (log.branch ?? ''),
    author: log.user ?? '',
    text: log.search,
    days: log.days ?? 0,
  });
  if (kept) void kept.then(() => repaint('git'));
  /* a commit is found by its repository and its hash: two repositories may have a commit by one hash */
  const keyOf = (root: string, hash: string): string => `${root} ${hash}`;
  const at = new Map(commits.map((commit, i) => [keyOf(commit.root, commit.hash), i]));
  /* where a parent is in the log, as far as it is read, among the commits of its repository: git may abbreviate a
     parent shorter or longer than its own commit says its hash */
  const rowOf = (root: string, parent: string): number | undefined => {
    const exact = at.get(keyOf(root, parent));
    if (exact !== undefined) return exact;
    const found = commits.findIndex(
      commit => commit.root === root && (commit.hash.startsWith(parent) || parent.startsWith(commit.hash)),
    );
    return found < 0 ? undefined : found;
  };
  const again = (): void => {
    renderGit();
    keep();
  };
  const sync = `${git.behind ? '↓' + git.behind : ''}${git.ahead ? ' ↑' + git.ahead : ''}${!git.behind && !git.ahead ? 'in sync' : ''}`;
  /* The branches and the tags under the folders their names have. The branch that is checked out says how far it is
     from the one it follows, and another one does where it is not where that one is. */
  const of = (kind: string, icon = 'branch'): RefRow[] =>
    inFolders<RefRow>(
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
        note: kind !== 'local' ? undefined : ref.name === git.branch ? sync : syncOf(ref) || undefined,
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
  /* whole says that every commit of what the log is kept to shows: all of them, or all a branch has behind it */
  const whole = !(log.search || log.user || log.days);
  const ROW_HEIGHT = 26;
  const laneX = (lane: number) => 14 + lane * 14;
  const rowY = (row: number) => row * ROW_HEIGHT + 13;
  const colourOf = (lane: number): string => `var(--${LANE_COLOURS[lane % LANE_COLOURS.length]})`;
  const height = commits.length * ROW_HEIGHT;
  const lines: Graph['lines'][number][] = [];
  let lanes = 1;
  /* A line goes from a commit to each of its parents. It leaves the commit into the lane the storage says it runs
     in, which is the one further out of the two where the storage says none, and comes into the lane of the parent
     just above it; a parent that is not read yet has its line run on to the end of what is read. They are drawn while
     the log is whole: kept to a user, a time or a text, a commit shows without its parents, and there is nothing to
     connect. */
  if (whole)
    commits.forEach((commit, row) => {
      const lane = commit.lane;
      lanes = Math.max(lanes, lane + 1);
      commit.parents.forEach((parent, nth) => {
        const parentRow = rowOf(commit.root, parent);
        if (parentRow === undefined && !git.more) return;
        const parentLane = parentRow === undefined ? lane : commits[parentRow].lane;
        const via = commit.parentLanes[nth] ?? Math.max(lane, parentLane);
        lanes = Math.max(lanes, via + 1);
        const [x, y, viaX] = [laneX(lane), rowY(row), laneX(via)];
        const out = via === lane ? '' : `C${x} ${y + 13} ${viaX} ${y + 13} ${viaX} ${y + ROW_HEIGHT}`;
        let d: string;
        if (parentRow === undefined) d = `M${x} ${y}${out}L${viaX} ${height}`;
        else {
          const [toX, toY] = [laneX(parentLane), rowY(parentRow)];
          if (via === parentLane) d = `M${x} ${y}${out}L${viaX} ${toY}`;
          else if (via !== lane && parentRow === row + 1)
            /* no row between them for the lane it runs in: straight from the one into the other */
            d = `M${x} ${y}C${x} ${y + 13} ${toX} ${y + 13} ${toX} ${toY}`;
          else d = `M${x} ${y}${out}L${viaX} ${toY - ROW_HEIGHT}C${viaX} ${toY - 13} ${toX} ${toY - 13} ${toX} ${toY}`;
        }
        lines.push({ colour: colourOf(via), d });
      });
    });
  const graph: Graph = {
    lines,
    dots: commits.map((commit, row) => ({
      x: laneX(whole ? commit.lane : 0),
      y: rowY(row),
      colour: colourOf(whole ? commit.lane : 0),
    })),
    width: Math.max(64, laneX(lanes - 1) + 22),
    height,
  };
  /* the branches and tags that are at a commit, by its repository and its hash: those of the project's own
     repository, and of a linked one what its link follows and the branches and tags there */
  const labels = new Map<string, RefLabel[]>();
  const label = (root: string, refs: readonly GitRef[], head: string): void => {
    for (const ref of refs) {
      const key = keyOf(root, ref.hash);
      labels.set(key, [
        ...(labels.get(key) ?? []),
        {
          name: ref.name,
          head: ref.name === head,
          colour:
            ref.name === head ? 'green' : ref.kind === 'tag' ? 'yellow' : ref.kind === 'remote' ? 'purple' : 'blue',
        },
      ]);
    }
  };
  if (!linked) label('', git.refs, git.branch);
  for (const one of linked ? [linked] : every ? git.linked : []) label(one.id, one.refs, one.at);
  /* Near the end of what is read, the next commits are read: as the list is scrolled, and where what is read does not
     fill it, as of a log that is kept to a text few commits have. A list that does not show reads nothing. */
  const readOn = (rows: HTMLElement): void => {
    if (git.more && rows.clientHeight && rows.scrollTop + rows.clientHeight > rows.scrollHeight - NEAR_THE_END)
      void git.moreLog().then(() => repaint('git'), refused);
  };
  /* The commit whose details show: the one that is selected, and the newest one where none is. A commit that is
     selected stays so where the log is kept to something it is not part of: its details are what was read of it. */
  const listed =
    commits.find(commit => commit.hash === log.selected && commit.root === log.selectedOf) ??
    (log.selected ? undefined : commits[0]);
  const chosenOf = listed ? listed.root : log.selectedOf;
  const chosen: Listed | undefined =
    listed ?? (details?.hash === log.selected && detailsIn === chosenOf ? details : undefined);
  if (listed || log.selected) readDetails(listed?.hash ?? log.selected, chosenOf);
  draw(
    body('git'),
    h(
      Fragment,
      null,
      tabs,
      h(Git, {
        head: git.branch
          ? {
              name: git.branch,
              as: 'HEAD',
              kind: 'local',
              label: 'HEAD (Current Branch)',
              icon: 'branch',
              current: true,
              selected: log.branch === git.branch,
            }
          : null,
        local: of('local'),
        remote: of('remote'),
        tags: of('tag', 'tagi'),
        linked: linkedRepos(),
        filters: {
          ...(git.linked.length ? { repository: linked ? linked.name : every ? ALL : OWN } : {}),
          branch: linked ? linked.at : log.branch || 'All',
          user: log.user || 'All',
          date: log.days ? 'Last ' + (log.days === 1 ? '24 hours' : '7 days') : 'All',
        },
        sizes,
        rows: commits.map((commit, i) => ({
          at: i,
          commit,
          when: whenOf(commit.at, now),
          selected: commit === listed,
          labels: labels.get(keyOf(commit.root, commit.hash)) ?? [],
          /* the repository a commit is of is said where the log has those of several */
          ...(every
            ? {
                root: {
                  name: git.linked.find(one => one.id === commit.root)?.name ?? OWN,
                  colour: `var(--${ROOT_COLOURS[Math.max(0, roots.indexOf(commit.root)) % ROOT_COLOURS.length]})`,
                  named: rootsNamed,
                  letters,
                },
              }
            : {}),
        })),
        graph,
        more: git.more,
        shown: chosen ? shownOf(chosen, chosenOf, now) : null,
        on: {
          search: text => {
            log.search = text.toLowerCase();
            renderGit();
          },
          /* the log of every repository, of the project's own, or of one a link reads: of what that link follows */
          repositories: button =>
            menuAt(button, [
              {
                label: ALL,
                checked: every,
                action: () => {
                  log.root = EVERY_ROOT;
                  log.branch = null;
                  again();
                },
              },
              '-',
              {
                label: OWN,
                checked: !linked && !every,
                action: () => {
                  log.root = '';
                  /* a commit of a linked repository is none of this log */
                  if (log.selectedOf) [log.selected, log.selectedOf] = ['', ''];
                  again();
                },
              },
              ...git.linked.map(one => ({
                label: one.name,
                hint: one.at,
                checked: one === linked,
                action: () => {
                  log.root = one.id;
                  log.selected = '';
                  log.selectedOf = '';
                  again();
                },
              })),
            ]),
          /* the stripes say the names of the repositories, or no longer */
          nameRoots: () => {
            rootsNamed = !rootsNamed;
            renderGit();
          },
          /* a branch that is chosen is one of the project's own repository, whose log shows then */
          branches: button =>
            menuAt(button, [
              {
                label: 'All branches',
                checked: !linked && !log.branch,
                action: () => {
                  if (linked) log.root = EVERY_ROOT;
                  log.branch = null;
                  again();
                },
              },
              '-',
              ...project.git.refs.map(ref => ({
                label: ref.name,
                checked: !linked && log.branch === ref.name,
                action: () => {
                  if (linked) log.root = EVERY_ROOT;
                  log.branch = ref.name;
                  again();
                },
              })),
            ]),
          users: button => {
            const me = storage.identity.user.name;
            menuAt(button, [
              {
                label: 'Everyone',
                checked: !log.user,
                action: () => {
                  log.user = null;
                  again();
                },
              },
              {
                label: 'Me',
                checked: log.user === me,
                action: () => {
                  log.user = me;
                  again();
                },
              },
              '-',
              ...project.git.people
                .filter(person => person !== me)
                .map(person => ({
                  label: person,
                  checked: log.user === person,
                  action: () => {
                    log.user = person;
                    again();
                  },
                })),
            ]);
          },
          dates: button =>
            menuAt(
              button,
              DAYS.map(([days, label]) => ({
                label,
                checked: log.days === days,
                action: () => {
                  log.days = days;
                  again();
                },
              })),
            ),
          fetch: () => void act(project.git.fetch()),
          keepTo: ref => {
            log.branch = !linked && log.branch === ref ? null : ref;
            if (linked) log.root = EVERY_ROOT;
            again();
          },
          fold: folder => {
            if (!closed.delete(folder)) closed.add(folder);
            renderGit();
          },
          refMenu: (row, x, y) => {
            const ref = git.refs.find(one => one.kind === row.kind && one.name === row.name);
            if (ref) menu(offeredOnRef(ref), x, y);
          },
          /* the bar is followed until it is let go: the branches grow to the right, the details to the left */
          resize: (part, event) => {
            const bar = event.currentTarget as HTMLElement;
            const [box, from] = [bar.parentElement!, sizes[part]];
            follow(event, bar, {
              move: dx => {
                sizes[part] = clamp(part === 'branches' ? from + dx : from - dx, 120, 640);
                box.style.setProperty(part === 'branches' ? '--g-br' : '--g-det', sizes[part] + 'px');
              },
            });
          },
          select: commit => {
            log.selected = commit.hash;
            log.selectedOf = commit.root;
            renderGit();
          },
          moreFiles: () => {
            filesAsked += FILES_AT_ONCE;
            renderGit();
          },
          fileDiff,
          fileMenu,
          menu: (commit, x, y) => {
            log.selected = commit.hash;
            log.selectedOf = commit.root;
            renderGit();
            /* a commit of a linked repository is read: nothing of it is taken into what is checked out here */
            if (commit.root) menu([{ label: 'Copy Revision Number', action: () => copy(commit.full) }], x, y);
            else offered(commit, x, y);
          },
          scrolled: readOn,
          /* a linked repository in the branch tree opens that item */
          open: itemId => {
            const item = byId(itemId);
            if (item) openDoc(item);
          },
        },
      }),
    ),
  );
  readOn($('#g-rows', body('git')));
}
