/* The graph of the Git log and the labels on its commits, worked out from the commits that are read: nothing here
   reads the page or the storage, so what the log draws can be said and tested on its own. */
import type { Commit, GitRef } from '../../../../../core/client/common/tool/kit';
import type { Graph, RefLabel } from './git-shared';
import { nth } from '../../../../../core/platform/present';

/* the colour of each lane of the graph */
const LANE_COLOURS = ['blue', 'green', 'orange'];
export const ROW_HEIGHT = 26;
const laneX = (lane: number): number => 14 + lane * 14;
const rowY = (row: number): number => row * ROW_HEIGHT + 13;
const colourOf = (lane: number): string => `var(--${LANE_COLOURS[lane % LANE_COLOURS.length]})`;

/* a commit is found by its repository and its hash: two repositories may have a commit by one hash */
export const commitKey = (root: string, hash: string): string => `${root} ${hash}`;

/* Where a parent is in the log, as far as it is read, among the commits of its repository: git may abbreviate a
   parent shorter or longer than its own commit says its hash. */
export function rowFinder(commits: readonly Commit[]): (root: string, parent: string) => number | undefined {
  const at = new Map(commits.map((commit, i) => [commitKey(commit.root, commit.hash), i]));
  return (root, parent) => {
    const exact = at.get(commitKey(root, parent));
    if (exact !== undefined) {
      return exact;
    }
    const found = commits.findIndex(
      commit => commit.root === root && (commit.hash.startsWith(parent) || parent.startsWith(commit.hash)),
    );
    return found < 0 ? undefined : found;
  };
}

/* the line from a commit in a row and a lane to one of its parents, which runs in the lane via; a parent that is not
   read (no row) has its line run on to the end of what is read */
function lineTo(
  [row, lane]: readonly [number, number],
  via: number,
  parent: readonly [number, number] | undefined,
  height: number,
): string {
  const [x, y, viaX] = [laneX(lane), rowY(row), laneX(via)];
  const out = via === lane ? '' : `C${x} ${y + 13} ${viaX} ${y + 13} ${viaX} ${y + ROW_HEIGHT}`;
  if (!parent) {
    return `M${x} ${y}${out}L${viaX} ${height}`;
  }
  const [toX, toY] = [laneX(parent[1]), rowY(parent[0])];
  if (via === parent[1]) {
    return `M${x} ${y}${out}L${viaX} ${toY}`;
  }
  /* no row between them for the lane it runs in: straight from the one into the other */
  if (via !== lane && parent[0] === row + 1) {
    return `M${x} ${y}C${x} ${y + 13} ${toX} ${y + 13} ${toX} ${toY}`;
  }
  return `M${x} ${y}${out}L${viaX} ${toY - ROW_HEIGHT}C${viaX} ${toY - 13} ${toX} ${toY - 13} ${toX} ${toY}`;
}

/* The graph of the commits that are read. A line goes from a commit to each of its parents. It leaves the commit into
   the lane the storage says it runs in, which is the one further out of the two where the storage says none, and
   comes into the lane of the parent just above it; a parent that is not read yet has its line run on to the end of
   what is read, where there is more to read. The lines are drawn while the log is whole: kept to a user, a time or a
   text, a commit shows without its parents, and there is nothing to connect. */
export function graphOf(commits: readonly Commit[], whole: boolean, more: boolean): Graph {
  const rowOf = rowFinder(commits);
  const height = commits.length * ROW_HEIGHT;
  const lines: Array<{ d: string; colour: string }> = [];
  let lanes = 1;
  if (whole) {
    commits.forEach((commit, row) => {
      const lane = commit.lane;
      lanes = Math.max(lanes, lane + 1);
      commit.parents.forEach((parent, line) => {
        const parentRow = rowOf(commit.root, parent);
        if (parentRow === undefined && !more) {
          return;
        }
        const parentLane = parentRow === undefined ? lane : nth(commits, parentRow).lane;
        const via = commit.parentLanes[line] ?? Math.max(lane, parentLane);
        lanes = Math.max(lanes, via + 1);
        const to = parentRow === undefined ? undefined : ([parentRow, parentLane] as const);
        lines.push({ colour: colourOf(via), d: lineTo([row, lane], via, to, height) });
      });
    });
  }
  return {
    lines,
    dots: commits.map((commit, row) => ({
      x: laneX(whole ? commit.lane : 0),
      y: rowY(row),
      colour: colourOf(whole ? commit.lane : 0),
    })),
    width: Math.max(64, laneX(lanes - 1) + 22),
    height,
  };
}

/* The branches and tags that are at a commit, by its repository and its hash (commitKey): of each repository its
   branches and tags, and the one that is checked out there, which is marked. */
export function labelsOf(
  repositories: ReadonlyArray<{ root: string; refs: readonly GitRef[]; head: string }>,
): Map<string, RefLabel[]> {
  const labels = new Map<string, RefLabel[]>();
  for (const { root, refs, head } of repositories) {
    for (const ref of refs) {
      const key = commitKey(root, ref.hash);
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
  }
  return labels;
}
