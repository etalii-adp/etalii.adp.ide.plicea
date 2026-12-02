/* What the Git tool window looks like: the branches, the log with its filters and its graph, and the commit that is
   selected. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import type { Commit } from '../storage';
import { KINDS } from './kinds';
import type { Item } from './types';

/* a branch or a tag in the list: what it is called, what it shows as, whether it is the one that is checked out and
   whether the log is kept to it; note is what stands behind it */
export interface RefRow {
  name: string;
  label: string;
  icon: string;
  current: boolean;
  selected: boolean;
  note?: string;
}
/* a label on a commit: a branch or a tag that is at it */
export interface RefLabel {
  name: string;
  colour: string;
  head: boolean;
}
/* a row of the log: a commit by its place in the log, when it was made in a few words, the labels on it, and whether
   it is the selected one */
export interface LogRow {
  at: number;
  commit: Commit;
  when: string;
  labels: readonly RefLabel[];
  selected: boolean;
}
/* the graph beside the log: a line from a commit to each of its parents, and a dot per commit */
export interface Graph {
  lines: readonly { d: string; colour: string }[];
  dots: readonly { x: number; y: number; colour: string }[];
  height: number;
}

/* what the Git tool window asks for; a filter gets its button, for the menu that goes under it */
export interface GitActions {
  search: (text: string) => void;
  branches: (button: HTMLElement) => void;
  users: (button: HTMLElement) => void;
  dates: (button: HTMLElement) => void;
  fetch: () => void;
  keepTo: (ref: string) => void;
  select: (commit: number) => void;
  open: (itemId: string) => void;
}

const Ref = ({ row, keepTo }: { row: RefRow; keepTo: (ref: string) => void }): VNode => (
  <div class={'row' + (row.selected ? ' sel' : '')} data-b={row.name} style="--d:0" onClick={() => keepTo(row.name)}>
    <span class="tw"></span>
    {ico(row.icon, row.current ? 'c-green' : 'c-muted')}
    <span class="nm">{row.label}</span>
    {row.note === undefined ? '' : <span class="ref">{row.note}</span>}
  </div>
);

/* filters are what the three filter buttons say; shown is the commit whose details show, and shownWhen when it was
   made, in a few words and in full */
export const Git = ({
  local,
  remote,
  tags,
  linked,
  filters,
  rows,
  graph,
  shown,
  shownWhen,
  on,
}: {
  local: readonly RefRow[];
  remote: readonly RefRow[];
  tags: readonly RefRow[];
  linked: readonly Item[];
  filters: { branch: string; user: string; date: string };
  rows: readonly LogRow[];
  graph: Graph;
  shown: Commit | undefined;
  shownWhen: { words: string; inFull: string } | null;
  on: GitActions;
}): VNode => (
  <div class="git">
    <div class="g-br" id="g-br">
      <h5>Local</h5>
      {local.map(row => (
        <Ref row={row} keepTo={on.keepTo} />
      ))}
      <h5>Remote · origin</h5>
      {remote.map(row => (
        <Ref row={row} keepTo={on.keepTo} />
      ))}
      <h5>Tags</h5>
      {tags.map(tag => (
        <Ref row={tag} keepTo={on.keepTo} />
      ))}
      <h5>Linked repositories</h5>
      {linked.map(repository => (
        <div class="row" style="--d:0" data-open={repository.id} onClick={() => on.open(repository.id)}>
          <span class="tw"></span>
          {ico('link', 'c-muted')}
          <span class="nm">{repository.name}</span>
          <span class="ref">{repository.link!.ref}</span>
        </div>
      ))}
    </div>
    <div class="g-log">
      <div class="g-bar">
        <input
          class="in"
          id="g-q"
          placeholder="Text or hash"
          aria-label="Search commits"
          onInput={event => on.search(event.currentTarget.value)}
        />
        <button class="tbtn" id="g-fb" onClick={event => on.branches(event.currentTarget)}>
          Branch: <b>{filters.branch}</b>
        </button>
        <button class="tbtn" id="g-fu" onClick={event => on.users(event.currentTarget)}>
          User: <b>{filters.user}</b>
        </button>
        <button class="tbtn" id="g-fd" onClick={event => on.dates(event.currentTarget)}>
          Date: <b>{filters.date}</b>
        </button>
        <span class="sp"></span>
        <button class="ib" id="g-fetch" title="Fetch all remotes" onClick={on.fetch}>
          {ico('fetch')}
        </button>
      </div>
      <div class="g-rows" id="g-rows">
        {rows.length ? (
          <>
            <svg width="64" height={graph.height}>
              {graph.lines.map(line => (
                <path d={line.d} style={`fill:none;stroke:${line.colour};stroke-width:1.6`} />
              ))}
              {graph.dots.map(dot => (
                <circle cx={dot.x} cy={dot.y} r="4" style={`fill:${dot.colour};stroke:var(--bg);stroke-width:1.5`} />
              ))}
            </svg>
            {rows.map(({ at, commit, when, labels, selected }) => (
              <button class={'g-row' + (selected ? ' on' : '')} data-c={at} onClick={() => on.select(at)}>
                {labels.map(label => (
                  <span class={'lbl c-' + label.colour}>{`${label.head ? 'HEAD → ' : ''}${label.name}`}</span>
                ))}
                <span class="msg">{commit.message}</span>
                <span class="who">{commit.author}</span>
                <time class="when">{when}</time>
              </button>
            ))}
          </>
        ) : (
          <div class="hint">No commits match these filters.</div>
        )}
      </div>
    </div>
    <div class="g-det" id="g-det">
      {shown ? (
        <>
          <h6>{shown.message}</h6>
          <p>
            <span class="mono">{shown.hash}</span>
            {` · ${shown.author} · `}
            <time title={shownWhen?.inFull}>{shownWhen?.words}</time>
          </p>
          {shown.touched.map(({ item: node, vcs }) => (
            <div>
              {ico(node.icon || KINDS[node.kind].icon, 'c-' + KINDS[node.kind].colour)}
              <span class={'nm v' + vcs}>{node.name}</span>
            </div>
          ))}
        </>
      ) : (
        ''
      )}
    </div>
  </div>
);
