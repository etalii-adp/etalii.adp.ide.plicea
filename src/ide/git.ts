/* The Git tool window: branch tree, commit graph with filters, commit details. */
import { h } from 'preact';
import { draw } from '../common/dom';
import { menuAt } from '../common/popups';
import { body } from './docks';
import { Git, type Graph, type RefRow } from './git.tsx';
import { byId, linkedRepos } from './model';
import { openDoc } from './open';
import { keep, state } from './state';
import { act, project, storage } from './storage';
import { daysBetween, inFull, whenOf } from '../storage/text';

/* the colour of each lane of the graph */
const LANE_COLOURS = ['blue', 'green', 'orange'];
/* the ages the log can be kept to, in days */
const DAYS: readonly (readonly [days: number | null, label: string])[] = [
  [null, 'Any time'],
  [1, 'Last 24 hours'],
  [7, 'Last 7 days'],
];

export function renderGit(): void {
  const log = state.git;
  const git = project.git;
  const commits = git.commits;
  const now = new Date();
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
  );
}
