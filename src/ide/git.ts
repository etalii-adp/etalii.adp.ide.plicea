/* The Git tool window: branch tree, commit graph with filters, commit details, and "Update Info" once an update
   brought something in. With it, "Update Project", wherever it is asked for. */
import { Fragment, h, type ComponentChild } from 'preact';
import { $, draw } from '../common/dom';
import { dialog, menuAt } from '../common/popups';
import { personal, UPDATE_ACTION, type UpdateWay } from '../storage';
import type { UpdateMethod } from '../storage/local';
import { body, show } from './docks';
import {
  Git,
  GitTabs,
  ResetAsk,
  UpdateForm,
  UpdateInfo,
  type GitTab,
  type Graph,
  type IncomingRow,
  type RefRow,
} from './git.tsx';
import { byId, linkedRepos } from './model';
import { openDoc } from './open';
import { repaint } from './repaint';
import { keep, state } from './state';
import { act, onAction, project, storage } from './storage';
import { daysBetween, inFull, plural, whenOf } from '../storage/text';

/* the colour of each lane of the graph */
const LANE_COLOURS = ['blue', 'green', 'orange'];
/* the ages the log can be kept to, in days */
const DAYS: readonly (readonly [days: number | null, label: string])[] = [
  [null, 'Any time'],
  [1, 'Last 24 hours'],
  [7, 'Last 7 days'],
];

/* which tab of the tool window shows; "Update Info" is there once an update brought something in */
let tab: GitTab = 'log';
/* what "Update Project" has chosen when it opens: what was chosen the last time */
let method: UpdateMethod = 'merge';

/* Takes in what the remote has, and says what came of it. What came in shows in "Update Info". */
function update(how: UpdateWay): void {
  const before = project.git.updateInfo;
  void act(project.git.update(how)).then(() => {
    if (project.git.updateInfo && project.git.updateInfo !== before) {
      tab = 'update';
      show('git');
    }
    repaint('git', 'commit', 'title', 'status');
  });
}
/* "Reset to the Remote Branch" asks once more, with how many commits that are */
function askReset(): void {
  const { branch, upstream, ahead } = project.git;
  /* a branch that follows none has nothing to be reset to: the storage says so */
  if (!upstream) return update('reset');
  dialog('Reset to the Remote Branch', h(ResetAsk, { branch, upstream, ahead }), 'Reset', () => update('reset'));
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
      update(method);
    },
    'Cancel',
    { label: 'Reset to the Remote Branch', action: askReset },
  );
}
/* "Update Project…", as the key, the arrow of the window's frame and the menus ask for it: it asks every time until
   "Don't show again" was ticked, and updates as the person's settings say from then on */
export function updateProject(): void {
  const kept = personal.get().update;
  if (kept) update(kept);
  else askUpdate();
}
/* a push that is refused because the remote has more offers the update, which asks as it always does */
onAction(UPDATE_ACTION, updateProject);

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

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

export function renderGit(): void {
  const log = state.git;
  const git = project.git;
  const commits = git.commits;
  const now = new Date();
  /* the tabs are there while there is something an update brought in */
  const info = git.updateInfo;
  if (!info) tab = 'log';
  const tabs = info
    ? h(GitTabs, {
        tab,
        when: inFull(info.at),
        pick: picked => {
          tab = picked;
          renderGit();
        },
        close: () => {
          git.forgetUpdate();
          renderGit();
        },
      })
    : null;
  if (info && tab === 'update') return draw(body('git'), h(Fragment, null, tabs, updateInfo(now)));
  const at = new Map(commits.map((commit, i) => [commit.hash, i]));
  /* the commits a commit has behind it, itself included, by their place in the log */
  const reach = (i: number | undefined): Set<number> => {
    const reached = new Set<number>();
    const follow = (j: number | undefined): void => {
      if (j === undefined || reached.has(j) || !commits[j]) return;
      reached.add(j);
      commits[j].parents.forEach(parent => follow(at.get(parent)));
    };
    follow(i);
    return reached;
  };
  const again = (): void => {
    renderGit();
    keep();
  };
  const sync = `${git.behind ? '↓' + git.behind : ''}${git.ahead ? ' ↑' + git.ahead : ''}${!git.behind && !git.ahead ? 'in sync' : ''}`;
  /* the branch that is checked out leads its list, and says how far it is from its remote */
  const of = (kind: string, icon = 'branch'): RefRow[] =>
    git.refs
      .filter(ref => ref.kind === kind)
      .sort((a, b) => Number(b.name === git.branch) - Number(a.name === git.branch))
      .map(ref => ({
        name: ref.name,
        label: ref.label,
        icon,
        current: ref.name === git.branch,
        selected: log.branch === ref.name,
        note: kind === 'local' && ref.name === git.branch ? sync : undefined,
      }));
  const head = (name: string): number | undefined => at.get(git.refs.find(ref => ref.name === name)?.hash ?? '');
  /* whole says that every commit of what the log is kept to shows: all of them, or all a branch has behind it */
  const inBranch = log.branch ? reach(head(log.branch)) : null;
  const whole = !(log.search || log.user || log.days);
  const shown = commits
    .map((_, i) => i)
    .filter(i => {
      const commit = commits[i];
      return (
        (!inBranch || inBranch.has(i)) &&
        (!log.user || commit.author === log.user) &&
        (!log.days || daysBetween(commit.at, now) < log.days) &&
        (!log.search || commit.message.toLowerCase().includes(log.search) || commit.hash.includes(log.search))
      );
    });
  const ROW_HEIGHT = 26;
  const laneX = (lane: number) => 14 + lane * 14;
  const rowY = (row: number) => row * ROW_HEIGHT + 13;
  /* the row each commit that shows has in the log */
  const rowOf = new Map(shown.map((i, row) => [i, row]));
  const graph: Graph = {
    lines: [],
    dots: shown.map((i, row) => ({
      x: laneX(whole ? commits[i].lane : 0),
      y: rowY(row),
      colour: `var(--${LANE_COLOURS[whole ? commits[i].lane : 0]})`,
    })),
    height: shown.length * ROW_HEIGHT,
  };
  const lines: Graph['lines'][number][] = [];
  /* A line goes from a commit to each of its parents, in the lanes they have in the whole log, between the rows they
     have now. They are drawn while the log is whole: kept to a user, a time or a text, a commit shows without its
     parents, and there is nothing to connect. */
  if (whole)
    shown.forEach((i, row) => {
      const commit = commits[i];
      commit.parents.forEach(parent => {
        const j = at.get(parent);
        const parentRow = j === undefined ? undefined : rowOf.get(j);
        if (j === undefined || parentRow === undefined) return;
        const lane = commit.lane;
        const parentLane = commits[j].lane;
        lines.push({
          colour: `var(--${LANE_COLOURS[Math.max(lane, parentLane)]})`,
          d:
            lane === parentLane
              ? `M${laneX(lane)} ${rowY(row)}L${laneX(lane)} ${rowY(parentRow)}`
              : lane < parentLane
                ? `M${laneX(lane)} ${rowY(row)}C${laneX(lane)} ${rowY(row) + 13} ${laneX(parentLane)} ${rowY(row) + 13} ${laneX(parentLane)} ${rowY(row) + ROW_HEIGHT}L${laneX(parentLane)} ${rowY(parentRow)}`
                : `M${laneX(lane)} ${rowY(row)}L${laneX(lane)} ${rowY(parentRow) - ROW_HEIGHT}C${laneX(lane)} ${rowY(parentRow) - 13} ${laneX(parentLane)} ${rowY(parentRow) - 13} ${laneX(parentLane)} ${rowY(parentRow)}`,
        });
      });
    });
  draw(
    body('git'),
    h(
      Fragment,
      null,
      tabs,
      h(Git, {
        local: of('local'),
        remote: of('remote'),
        tags: of('tag', 'tagi'),
        linked: linkedRepos(),
        filters: {
          branch: log.branch || 'All',
          user: log.user || 'All',
          date: log.days ? 'Last ' + (log.days === 1 ? '24 hours' : '7 days') : 'All',
        },
        rows: shown.map(i => ({
          at: i,
          commit: commits[i],
          when: whenOf(commits[i].at, now),
          selected: log.selected === i,
          labels: git.refs
            .filter(ref => ref.hash === commits[i].hash)
            .map(ref => ({
              name: ref.name,
              head: ref.name === git.branch,
              colour:
                ref.name === git.branch
                  ? 'green'
                  : ref.kind === 'tag'
                    ? 'yellow'
                    : ref.kind === 'remote'
                      ? 'purple'
                      : 'blue',
            })),
        })),
        graph: { ...graph, lines },
        shown: commits[log.selected] || commits[0],
        shownWhen: (at => (at ? { words: whenOf(at, now), inFull: inFull(at) } : null))(
          (commits[log.selected] || commits[0])?.at,
        ),
        on: {
          search: text => {
            log.search = text.toLowerCase();
            renderGit();
          },
          branches: button =>
            menuAt(button, [
              {
                label: 'All branches',
                checked: !log.branch,
                action: () => {
                  log.branch = null;
                  again();
                },
              },
              '-',
              ...project.git.refs.map(ref => ({
                label: ref.name,
                checked: log.branch === ref.name,
                action: () => {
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
            log.branch = log.branch === ref ? null : ref;
            again();
          },
          select: commit => {
            log.selected = commit;
            renderGit();
          },
          /* a linked repository in the branch tree opens that item */
          open: itemId => {
            const item = byId(itemId);
            if (item) openDoc(item);
          },
        },
      }),
    ),
  );
}
