/* What the Git tool window looks like: the branches, the log with its filters and its graph, and the commit that is
   selected; beside the log, once an update brought something in, "Update Info". With them, what "Update Project"
   asks. */
import type { ComponentChild, VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../common/icons.tsx';
import type { Commit, Vcs } from '../storage';
import type { UpdateMethod } from '../storage/local';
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

/* the tabs of the tool window, which are there once an update brought something in: the log, and what came in, with
   when that was; close takes "Update Info" away */
export type GitTab = 'log' | 'update' | 'compare';
/* a tab beside the log: what it says, what closing it is called, and what closes it */
export interface MoreTab {
  id: Exclude<GitTab, 'log'>;
  label: ComponentChild;
  closes: string;
  close: () => void;
}
export const GitTabs = ({
  tab,
  more,
  pick,
}: {
  tab: GitTab;
  more: readonly MoreTab[];
  pick: (tab: GitTab) => void;
}): VNode => (
  <div class="cm-tabs" role="tablist">
    <button
      role="tab"
      id="g-tab-log"
      class={tab === 'log' ? 'on' : ''}
      aria-selected={tab === 'log'}
      onClick={() => pick('log')}
    >
      Log
    </button>
    {more.map(one => (
      <>
        <button
          role="tab"
          id={'g-tab-' + one.id}
          class={tab === one.id ? 'on' : ''}
          aria-selected={tab === one.id}
          onClick={() => pick(one.id)}
        >
          {one.label}
        </button>
        <button
          class="ib g-tab-x"
          id={one.id === 'update' ? 'g-tab-close' : 'g-tab-close-' + one.id}
          title={one.closes}
          aria-label={one.closes}
          onClick={one.close}
        >
          {ico('x')}
        </button>
      </>
    ))}
  </div>
);
/* what the tab of an update says: when it was */
export const UpdateTab = ({ when }: { when: string }): VNode => (
  <>
    Update Info: <time>{when}</time>
  </>
);

/* a commit that came in with an update, with when it was made in a few words and in full */
export interface IncomingRow {
  hash: string;
  message: string;
  author: string;
  when: string;
  inFull: string;
}
/* "Update Info": the commits that came in, the newest first, and the files that are another now, each as its coloured
   name followed in grey by its folder; summary says how many of each */
export const UpdateInfo = ({
  summary,
  rows,
  files,
}: {
  summary: string;
  rows: readonly IncomingRow[];
  files: readonly { name: string; folder: string; vcs: Vcs }[];
}): VNode => (
  <div class="git g-up">
    <div class="g-log">
      <div class="g-rows" id="g-up-rows" role="list" aria-label="Commits that came in">
        {rows.map(row => (
          <div class="g-row" role="listitem" title={row.hash}>
            <span class="msg">{row.message}</span>
            <span class="who">{row.author}</span>
            <time class="when" title={row.inFull}>
              {row.when}
            </time>
          </div>
        ))}
      </div>
    </div>
    <div class="g-uf" id="g-up-files">
      <h6>{summary}</h6>
      {files.map(file => (
        <div class="sf-f">
          {ico('file', 'c-muted')}
          <span class={'mono nm v' + file.vcs}>{file.name}</span>
          <small>{file.folder}</small>
        </div>
      ))}
    </div>
  </div>
);

/* A branch, a tag or a commit beside what is checked out: the commits only it has, the commits only what is checked
   out has, and the files that are another there. */
export const Compared = ({
  theirs,
  ours,
  onlyTheirs,
  onlyOurs,
  summary,
  files,
}: {
  theirs: readonly IncomingRow[];
  ours: readonly IncomingRow[];
  /* what is said over each list */
  onlyTheirs: string;
  onlyOurs: string;
  summary: string;
  files: readonly { name: string; folder: string; vcs: Vcs }[];
}): VNode => {
  const list = (id: string, heading: string, rows: readonly IncomingRow[]): VNode => (
    <>
      <h6>{heading}</h6>
      <div class="g-rows" id={id} role="list" aria-label={heading}>
        {rows.map(row => (
          <div class="g-row" role="listitem" title={row.hash}>
            <span class="msg">{row.message}</span>
            <span class="who">{row.author}</span>
            <time class="when" title={row.inFull}>
              {row.when}
            </time>
          </div>
        ))}
        {rows.length ? '' : <div class="g-none">No commits</div>}
      </div>
    </>
  );
  return (
    <div class="git g-up g-cmp">
      <div class="g-log">
        {list('g-cmp-theirs', onlyTheirs, theirs)}
        {list('g-cmp-ours', onlyOurs, ours)}
      </div>
      <div class="g-uf" id="g-cmp-files">
        <h6>{summary}</h6>
        {files.map(file => (
          <div class="sf-f">
            {ico('file', 'c-muted')}
            <span class={'mono nm v' + file.vcs}>{file.name}</span>
            <small>{file.folder}</small>
          </div>
        ))}
      </div>
    </div>
  );
};

/* What "Update Project" asks: whether what the remote has is merged into the branch or the branch is rebased on top
   of it, and whether it is asked again. how is the one that is chosen when it opens. */
export const UpdateForm = ({ how }: { how: UpdateMethod }): VNode => (
  <>
    <label class="cm-opt">
      <input type="radio" name="up-how" id="up-merge" checked={how === 'merge'} />
      Merge incoming changes into the current branch
    </label>
    <label class="cm-opt">
      <input type="radio" name="up-how" id="up-rebase" checked={how === 'rebase'} />
      Rebase the current branch on top of incoming changes
    </label>
    <label class="cm-opt up-dont">
      <input type="checkbox" id="up-dont" />
      Don't show again
    </label>
  </>
);
/* what "Reset to the Remote Branch" asks before it is done: ahead is how many commits were not pushed */
export const ResetAsk = ({ branch, upstream, ahead }: { branch: string; upstream: string; ahead: number }): VNode => (
  <p>
    {`${branch} will be as ${upstream} has it. ` +
      (ahead
        ? `${ahead} ${ahead === 1 ? 'commit that was' : 'commits that were'} not pushed will be gone, and cannot be brought back here. `
        : '') +
      'What is changed and not committed stays.'}
  </p>
);

/* a commit that goes out with a push: its message, and who made it when, which shows when it is pointed at */
export interface OutgoingRow {
  hash: string;
  message: string;
  about: string;
}
/* a folder of the files a push sends, with the files of it by their names */
export interface OutgoingFolder {
  folder: string;
  files: readonly { name: string; vcs: Vcs }[];
}
/* What "Push Commits" shows before anything goes: on the left the line of the branch, where it goes on the remote,
   and the commits that go out under it; on the right the files of what is selected there, folder by folder with how
   many files each holds. The line is selected at first, and shows the files of all of the commits. filesOf gives the
   files of a commit by its place in the list, and of all of them for -1. */
export const PushForm = ({
  branch,
  remote,
  remoteBranch,
  isNew,
  rows,
  filesOf,
  count,
}: {
  branch: string;
  remote: string;
  remoteBranch: string;
  isNew: boolean;
  rows: readonly OutgoingRow[];
  filesOf: (commit: number) => readonly OutgoingFolder[];
  count: (files: number) => string;
}): VNode => {
  const [chosen, choose] = useState(-1);
  return (
    <div class="push">
      <div class="push-c" id="push-commits" role="listbox" aria-label="Commits to push">
        <button
          type="button"
          role="option"
          class={'push-l' + (chosen < 0 ? ' on' : '')}
          aria-selected={chosen < 0}
          onClick={() => choose(-1)}
        >
          {branch}
          {' → '}
          <b>{remote}</b>
          {' : '}
          <b>{remoteBranch}</b>
          {isNew ? ' ' : ''}
          {isNew ? <span class="push-new">New</span> : ''}
        </button>
        {rows.map((row, at) => (
          <button
            type="button"
            role="option"
            class={'push-r' + (chosen === at ? ' on' : '')}
            aria-selected={chosen === at}
            title={row.about}
            data-c={at}
            onClick={() => choose(at)}
          >
            {row.message}
          </button>
        ))}
      </div>
      <div class="push-f" id="push-files" aria-label="Files of what is selected">
        {filesOf(chosen).map(group => (
          <>
            <div class="push-d">
              {ico('folder', 'c-muted')}
              <span class="nm">{group.folder}</span>
              <small>{count(group.files.length)}</small>
            </div>
            {group.files.map(file => (
              <div class="sf-f">
                {ico('file', 'c-muted')}
                <span class={'mono nm v' + file.vcs}>{file.name}</span>
              </div>
            ))}
          </>
        ))}
      </div>
    </div>
  );
};
/* what "Force Push" asks before it writes over what the remote has */
export const ForceAsk = ({ branch, target }: { branch: string; target: string }): VNode => (
  <p>
    {`${branch} will be force pushed to ${target}, which writes over the commits the remote has and ${branch} has not. ` +
      'It is refused where somebody pushed there since the last fetch.'}
  </p>
);
/* What "Push Rejected" asks: the remote has commits that are not here, and they are taken in before the push goes
   again, merged or with the branch rebased on top of them; and whether to do so without asking from now on. */
export const RejectedForm = ({ words }: { words: string }): VNode => (
  <>
    <p>{words}</p>
    <label class="cm-opt up-dont">
      <input type="checkbox" id="pr-remember" />
      Remember the update method choice and silently update in future
    </label>
  </>
);
