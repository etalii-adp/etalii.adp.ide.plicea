/* What the Git tool window looks like: the branches, the log with its filters and its graph, and the commit that is
   selected; beside the log, once an update brought something in, "Update Info". With them, what "Update Project"
   and "Git Reset" ask. */
import type { ComponentChild, VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../../core/client/common/tool/kit';
import type { Commit, Vcs } from '../../../../core/client/common/tool/kit';
import type { UpdateMethod } from '../../../../core/client/common/tool/kit';
import { iconColour, KINDS } from './reach';
import { Sash } from '../../../../core/client/common/tool/kit';
import { SyncCount, type SyncWay } from '../../../../core/client/common/tool/kit';
import type { Item } from '../../../../core/client/common/tool/kit';

/* a branch or a tag in the list: what it is called, what it shows as, whether it is the one that is checked out and
   whether the log is kept to it; note is what stands behind it, and behind and ahead how many commits a local branch
   has to take in and to push, drawn as the title bar draws them. depth is how many folders it is in, and a folder of
   branches is a row that is only there to be read. as is what the row is found by where that is not its name. */
export interface RefRow {
  name: string;
  label: string;
  icon: string;
  current: boolean;
  selected: boolean;
  note?: string;
  behind?: number;
  ahead?: number;
  depth?: number;
  folder?: boolean;
  as?: string;
  /* what it is among the refs of git: a local branch, one of a remote, or a tag; and of a folder, whether it shows
     what is in it */
  kind?: string;
  open?: boolean;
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
  /* the repository it is of, where the log has the commits of several: its name, its colour, and whether the name
     shows beside the stripe in that colour, in a column as wide as the longest of the names, in letters */
  root?: { name: string; colour: string; named: boolean; letters: number };
}
/* the graph beside the log: a line from a commit to each of its parents, and a dot per commit */
export interface Graph {
  lines: readonly { d: string; colour: string }[];
  dots: readonly { x: number; y: number; colour: string }[];
  width: number;
  height: number;
}
/* The commit whose details show: the first line of its message and the rest of it, who made it when, in a few words
   and in full, who committed it where that is somebody else, the branches that have it, in a line and all of them,
   and its files under the item they are of. */
export interface CommitShown {
  subject: string;
  body: string;
  hash: string;
  author: string;
  committer: string;
  when: { words: string; inFull: string };
  branches: string;
  allBranches: string;
  groups: readonly {
    item?: Item;
    vcs: Vcs;
    /* at is which of the files that were read it is */
    files: readonly { at: number; name: string; folder: string; vcs: Vcs }[];
  }[];
  /* how many files more the commit has than are listed, in words, where it has more */
  moreFiles: string;
}

/* what the Git tool window asks for; a filter gets its button, for the menu that goes under it */
export interface GitActions {
  search: (text: string) => void;
  branches: (button: HTMLElement) => void;
  users: (button: HTMLElement) => void;
  dates: (button: HTMLElement) => void;
  fetch: () => void;
  /* the repositories whose log can show are offered, where the project has linked ones */
  repositories: (button: HTMLElement) => void;
  /* the stripe of a commit's repository was clicked: the names of the repositories show, or no longer */
  nameRoots: () => void;
  keepTo: (ref: string) => void;
  /* a folder of branches is closed, or opened again */
  fold: (folder: string) => void;
  /* a branch or a tag is asked for what can be done with it */
  refMenu: (row: RefRow, x: number, y: number) => void;
  /* the bar between the branches and the log, or between the log and the commit, is taken hold of */
  resize: (part: 'branches' | 'details', event: PointerEvent) => void;
  /* a commit is selected, and asked for what can be done with it */
  select: (commit: Commit) => void;
  /* more of the files of the commit whose details show are listed */
  moreFiles: () => void;
  /* a file of that commit is asked for its difference, and for what can be done with it */
  fileDiff: (at: number) => void;
  fileMenu: (at: number, x: number, y: number) => void;
  menu: (commit: Commit, x: number, y: number) => void;
  /* the list of commits was scrolled */
  scrolled: (rows: HTMLElement) => void;
  open: (itemId: string) => void;
}

/* the commits a branch has to take in or to push, where it has any: the title bar's arrow in its colour, and how many */
const syncMark = (way: SyncWay, count = 0): VNode | '' =>
  count ? (
    <span
      class={'g-' + way}
      title={`${count} ${count === 1 ? 'commit' : 'commits'} to ${way === 'ahead' ? 'push' : 'update'}`}
    >
      <SyncCount way={way} count={count} />
    </span>
  ) : (
    ''
  );

const Ref = ({ row, on }: { row: RefRow; on: GitActions }): VNode =>
  row.folder ? (
    <div class="row g-fold" data-fold={row.name} style={`--d:${row.depth ?? 0}`} onClick={() => on.fold(row.name)}>
      <span class={'tw' + (row.open ? ' open' : '')}>{ico('chev')}</span>
      {ico('folder', 'c-muted')}
      <span class="nm">{row.label}</span>
    </div>
  ) : (
    <div
      class={'row' + (row.selected ? ' sel' : '')}
      data-b={row.as ?? row.name}
      style={`--d:${row.depth ?? 0}`}
      onClick={() => on.keepTo(row.name)}
      onContextMenu={event => {
        event.preventDefault();
        on.refMenu(row, event.clientX, event.clientY);
      }}
    >
      <span class="tw"></span>
      {ico(row.icon, row.current ? 'c-green' : 'c-muted')}
      <span class="nm">{row.label}</span>
      {row.behind || row.ahead ? (
        <span class="ref g-sync">
          {syncMark('behind', row.behind)}
          {syncMark('ahead', row.ahead)}
        </span>
      ) : row.note === undefined ? (
        ''
      ) : (
        <span class="ref">{row.note}</span>
      )}
    </div>
  );

/* the small arrow of a button that opens a list under itself */
const Drop = (): VNode => ico('dropdown', 'c-muted drop');

/* filters are what the three filter buttons say; head is the row of what is checked out, more says that the log goes
   on after what is read of it, and shown the commit whose details show; sizes is how wide the branches and the
   commit's details are, in pixels */
export const Git = ({
  head,
  local,
  remote,
  tags,
  linked,
  filters,
  sizes,
  rows,
  graph,
  more,
  shown,
  on,
}: {
  head: RefRow | null;
  local: readonly RefRow[];
  remote: readonly RefRow[];
  tags: readonly RefRow[];
  linked: readonly Item[];
  filters: { repository?: string; branch: string; user: string; date: string };
  sizes: { branches: number; details: number };
  rows: readonly LogRow[];
  graph: Graph;
  more: boolean;
  shown: CommitShown | null;
  on: GitActions;
}): VNode => (
  <div class="git" style={`--g-br:${sizes.branches}px;--g-det:${sizes.details}px`}>
    <div class="g-br" id="g-br">
      {head ? <Ref row={head} on={on} /> : ''}
      <h5>Local</h5>
      {local.map(row => (
        <Ref row={row} on={on} />
      ))}
      <h5>Remote</h5>
      {remote.map(row => (
        <Ref row={row} on={on} />
      ))}
      <h5>Tags</h5>
      {tags.map(tag => (
        <Ref row={tag} on={on} />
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
    <Sash id="g-sash-br" grab={event => on.resize('branches', event)} />
    <div class="g-log">
      <div class="g-bar">
        <input
          class="in"
          id="g-q"
          placeholder="Text or hash"
          aria-label="Search commits"
          onInput={event => on.search(event.currentTarget.value)}
        />
        {filters.repository === undefined ? (
          ''
        ) : (
          <button class="tbtn" id="g-fr" onClick={event => on.repositories(event.currentTarget)}>
            Repository: <b>{filters.repository}</b>
            <Drop />
          </button>
        )}
        <button class="tbtn" id="g-fb" onClick={event => on.branches(event.currentTarget)}>
          Branch: <b>{filters.branch}</b>
          <Drop />
        </button>
        <button class="tbtn" id="g-fu" onClick={event => on.users(event.currentTarget)}>
          User: <b>{filters.user}</b>
          <Drop />
        </button>
        <button class="tbtn" id="g-fd" onClick={event => on.dates(event.currentTarget)}>
          Date: <b>{filters.date}</b>
          <Drop />
        </button>
        <span class="sp"></span>
        <button class="ib" id="g-fetch" title="Fetch all remotes" onClick={on.fetch}>
          {ico('fetch')}
        </button>
      </div>
      <div
        class="g-rows"
        id="g-rows"
        style={`--gw:${graph.width}px`}
        onScroll={event => on.scrolled(event.currentTarget)}
      >
        {rows.length ? (
          <>
            <svg width={graph.width} height={graph.height}>
              {graph.lines.map(line => (
                <path d={line.d} style={`fill:none;stroke:${line.colour};stroke-width:1.6`} />
              ))}
              {graph.dots.map(dot => (
                <circle cx={dot.x} cy={dot.y} r="4" style={`fill:${dot.colour};stroke:var(--bg);stroke-width:1.5`} />
              ))}
            </svg>
            {rows.map(({ at, commit, when, labels, selected, root }) => (
              <button
                class={'g-row' + (selected ? ' on' : '')}
                data-c={at}
                data-h={commit.hash}
                onClick={() => on.select(commit)}
                onContextMenu={event => {
                  event.preventDefault();
                  on.menu(commit, event.clientX, event.clientY);
                }}
              >
                {root ? (
                  <span
                    class={'g-root' + (root.named ? ' named' : '')}
                    style={`--of:${root.colour};--letters:${root.letters}`}
                    title={root.named ? 'Hide the names of the repositories' : root.name}
                    data-root={root.name}
                    onClick={event => {
                      event.stopPropagation();
                      on.nameRoots();
                    }}
                  >
                    {root.named ? root.name : ''}
                  </span>
                ) : (
                  ''
                )}
                {labels.map(label => (
                  <span class={'lbl c-' + label.colour}>{`${label.head ? 'HEAD → ' : ''}${label.name}`}</span>
                ))}
                <span class="msg">{commit.message}</span>
                {/* a star says that somebody else committed it */}
                <span class="who" title={commit.committer ? `Committed by ${commit.committer}` : undefined}>
                  {commit.author + (commit.committer ? '*' : '')}
                </span>
                <time class="when">{when}</time>
              </button>
            ))}
          </>
        ) : more ? (
          /* nothing was found so far, and the commits that follow are being read */
          ''
        ) : (
          <div class="hint">No commits match these filters.</div>
        )}
      </div>
    </div>
    <Sash id="g-sash-det" grab={event => on.resize('details', event)} />
    <div class="g-det" id="g-det">
      {shown ? (
        <>
          <h6>{shown.subject}</h6>
          {shown.body ? <pre class="g-body">{shown.body}</pre> : ''}
          <p>
            <span class="mono">{shown.hash}</span>
            {` · ${shown.author} · `}
            <time title={shown.when.inFull}>{shown.when.words}</time>
            {shown.committer ? ` · committed by ${shown.committer}` : ''}
          </p>
          {shown.branches ? (
            <p class="g-in" title={shown.allBranches}>
              {shown.branches}
            </p>
          ) : (
            ''
          )}
          {shown.groups.map(({ item: node, vcs, files }) => (
            <>
              {node ? (
                <div>
                  {ico(node.icon || KINDS[node.kind].icon, 'c-' + iconColour(node))}
                  <span class={'nm v' + vcs}>{node.name}</span>
                </div>
              ) : (
                ''
              )}
              {files.map(file => (
                <div
                  class="sf-f g-file"
                  data-f={file.at}
                  onDblClick={() => on.fileDiff(file.at)}
                  onContextMenu={event => {
                    event.preventDefault();
                    on.fileMenu(file.at, event.clientX, event.clientY);
                  }}
                >
                  {ico('file', 'c-muted')}
                  <span class={'mono nm v' + file.vcs}>{file.name}</span>
                  <small>{file.folder}</small>
                </div>
              ))}
            </>
          ))}
          {shown.moreFiles ? (
            <button class="g-more" id="g-more" onClick={on.moreFiles}>
              {shown.moreFiles}
            </button>
          ) : (
            ''
          )}
        </>
      ) : (
        ''
      )}
    </div>
  </div>
);

/* the tabs of the tool window, which are there once an update brought something in: the log, and what came in, with
   when that was; close takes "Update Info" away */
export type GitTab = 'log' | 'update' | 'compare' | 'history';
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
  diff,
}: {
  theirs: readonly IncomingRow[];
  ours: readonly IncomingRow[];
  /* what is said over each list */
  onlyTheirs: string;
  onlyOurs: string;
  summary: string;
  files: readonly { name: string; folder: string; vcs: Vcs }[];
  /* a file is asked for its difference, by where it is in the list */
  diff: (at: number) => void;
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
        {files.map((file, at) => (
          <div class="sf-f g-file" data-f={at} onDblClick={() => diff(at)}>
            {ico('file', 'c-muted')}
            <span class={'mono nm v' + file.vcs}>{file.name}</span>
            <small>{file.folder}</small>
          </div>
        ))}
      </div>
    </div>
  );
};

/* a commit of the history of a file, with when it was made in a few words and in full */
export interface HistoryRow extends IncomingRow {
  selected: boolean;
}
/* "History": the commits that changed a file, the newest first, and beside them the one that is selected: its message,
   its hash, who made it and when. words stands in the place of the commits where there are none to show. A commit is
   selected by its hash, and asked for its difference and for what can be done with it. */
export const History = ({
  name,
  words,
  rows,
  chosen,
  on,
}: {
  name: string;
  words: string;
  rows: readonly HistoryRow[];
  chosen: { message: string; hash: string; author: string; inFull: string } | null;
  on: {
    select: (hash: string) => void;
    diff: (hash: string) => void;
    menu: (hash: string, x: number, y: number) => void;
    scrolled: (rows: HTMLElement) => void;
  };
}): VNode => (
  <div class="git g-up g-hist">
    <div class="g-log">
      <div
        class="g-rows"
        id="g-hist-rows"
        aria-label={`Commits that changed ${name}`}
        onScroll={event => on.scrolled(event.currentTarget)}
      >
        {rows.map(row => (
          <button
            class={'g-row' + (row.selected ? ' on' : '')}
            data-h={row.hash}
            onClick={() => on.select(row.hash)}
            onDblClick={() => on.diff(row.hash)}
            onContextMenu={event => {
              event.preventDefault();
              on.menu(row.hash, event.clientX, event.clientY);
            }}
          >
            <span class="msg">{row.message}</span>
            <span class="who">{row.author}</span>
            <time class="when" title={row.inFull}>
              {row.when}
            </time>
          </button>
        ))}
        {words ? <div class="hint">{words}</div> : ''}
      </div>
    </div>
    <div class="g-uf" id="g-hist-commit">
      {chosen ? (
        <>
          <pre class="g-body">{chosen.message}</pre>
          <p>
            <span class="mono">{chosen.hash}</span>
            {` · ${chosen.author} · `}
            <time>{chosen.inFull}</time>
          </p>
        </>
      ) : (
        ''
      )}
    </div>
  </div>
);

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
/* What "Git Reset" asks before the branch is at a commit: what becomes of the files and of what is to be committed.
   Mixed is the one that is chosen when it opens. */
export const ResetModes = ({ branch, to }: { branch: string; to: string }): VNode => (
  <>
    <p>{`${branch} will be at ${to}. What becomes of the files and of what is to be committed is as chosen here:`}</p>
    <label class="cm-opt">
      <input type="radio" name="rs-how" id="rs-soft" />
      <span>
        <b>Soft</b> Files won't change, differences will be staged for commit.
      </span>
    </label>
    <label class="cm-opt">
      <input type="radio" name="rs-how" id="rs-mixed" checked />
      <span>
        <b>Mixed</b> Files won't change, differences won't be staged.
      </span>
    </label>
    <label class="cm-opt">
      <input type="radio" name="rs-how" id="rs-hard" />
      <span>
        <b>Hard</b> Files will be reverted to the state of the selected commit. Warning: any local changes will be lost.
      </span>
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
  define,
  branch,
  remote,
  remoteBranch,
  isNew,
  rows,
  filesOf,
  count,
}: {
  /* what is asked of a repository with no remote, or nothing */
  define: ComponentChild;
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
    <>
      {define}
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
    </>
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
