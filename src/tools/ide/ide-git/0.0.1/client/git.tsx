/* What the Git tool window looks like: the branches, the log with its filters and its graph, and the commit that is
   selected; beside the log, once an update brought something in, "Update Info". With them, what "Update Project"
   and "Git Reset" ask. */
import type { ComponentChild, VNode } from 'preact';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import {
  type Vcs,
  type UpdateMethod,
  RowNote,
  Sash,
  Tab,
  TabStrip,
  SyncCount,
  type SyncWay,
  type Item,
  pressKeys,
} from '../../../../../core/client/common/tool/kit';
import { iconColour, KINDS } from './reach';
import {
  type RefRow,
  type LogRow,
  type Graph,
  type CommitShown,
  type GitActions,
  Drop,
  type GitTab,
  type MoreTab,
  type IncomingRow,
  type HistoryRow,
  type OutgoingRow,
  type OutgoingFolder,
  usePushForm,
} from './git-shared';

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
    <div
      class="row g-fold"
      data-fold={row.name}
      style={`--d:${row.depth ?? 0}`}
      onClick={() => {
        on.fold(row.name);
      }}
      role="button"
      tabIndex={0}
      aria-expanded={!!row.open}
      onKeyDown={pressKeys(() => {
        on.fold(row.name);
      })}
    >
      <span class={'tw' + (row.open ? ' open' : '')}>{ico('chev')}</span>
      {ico('folder', 'c-muted')}
      <span class="nm">{row.label}</span>
    </div>
  ) : (
    <div
      class={'row' + (row.selected ? ' sel' : '')}
      data-b={row.as ?? row.name}
      style={`--d:${row.depth ?? 0}`}
      onClick={() => {
        on.keepTo(row.name);
      }}
      role="button"
      tabIndex={0}
      aria-pressed={!!row.selected}
      onKeyDown={pressKeys(() => {
        on.keepTo(row.name);
      })}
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

/* filters are what the three filter buttons say; head is the row of what is checked out, more says that the log goes
   on after what is read of it, and shown the commit whose details show; sizes is how wide the branches and the
   commit's details are, in pixels */
export const Git = ({
  head,
  local,
  remote,
  tags,
  linked,
  at,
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
  /* the branch or the tag each linked repository is at, by the id of its link */
  at: ReadonlyMap<string, string>;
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
        <div
          class="row"
          style="--d:0"
          data-open={repository.id}
          onClick={() => {
            on.open(repository.id);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={pressKeys(() => {
            on.open(repository.id);
          })}
        >
          <span class="tw"></span>
          {ico('link', 'c-muted')}
          <span class="nm">{repository.name}</span>
          <span class="ref">{at.get(repository.id) ?? repository.link?.ref}</span>
        </div>
      ))}
    </div>
    <Sash
      id="g-sash-br"
      grab={event => {
        on.resize('branches', event);
      }}
    />
    <div class="g-log">
      <div class="g-bar">
        <input
          class="in"
          id="g-q"
          placeholder="Text or hash"
          aria-label="Search commits"
          onInput={event => {
            on.search(event.currentTarget.value);
          }}
        />
        {filters.repository === undefined ? (
          ''
        ) : (
          <button
            class="tbtn"
            id="g-fr"
            onClick={event => {
              on.repositories(event.currentTarget);
            }}
          >
            Repository: <b>{filters.repository}</b>
            <Drop />
          </button>
        )}
        <button
          class="tbtn"
          id="g-fb"
          onClick={event => {
            on.branches(event.currentTarget);
          }}
        >
          Branch: <b>{filters.branch}</b>
          <Drop />
        </button>
        <button
          class="tbtn"
          id="g-fu"
          onClick={event => {
            on.users(event.currentTarget);
          }}
        >
          User: <b>{filters.user}</b>
          <Drop />
        </button>
        <button
          class="tbtn"
          id="g-fd"
          onClick={event => {
            on.dates(event.currentTarget);
          }}
        >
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
        onScroll={event => {
          on.scrolled(event.currentTarget);
        }}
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
                onClick={() => {
                  on.select(commit);
                }}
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
                    role="button"
                    tabIndex={0}
                    aria-label={root.name}
                    aria-pressed={!!root.named}
                    onKeyDown={pressKeys(() => {
                      on.nameRoots();
                    })}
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
    <Sash
      id="g-sash-det"
      grab={event => {
        on.resize('details', event);
      }}
    />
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
                  onDblClick={() => {
                    on.fileDiff(file.at);
                  }}
                  onContextMenu={event => {
                    event.preventDefault();
                    on.fileMenu(file.at, event.clientX, event.clientY);
                  }}
                >
                  {ico('file', 'c-muted')}
                  <span class={'mono nm v' + file.vcs}>{file.name}</span>
                  <RowNote>{file.folder}</RowNote>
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

export const GitTabs = ({
  tab,
  more,
  pick,
}: {
  tab: GitTab;
  more: readonly MoreTab[];
  pick: (tab: GitTab) => void;
}): VNode => (
  <TabStrip label="Git">
    <Tab
      id="g-tab-log"
      on={tab === 'log'}
      choose={() => {
        pick('log');
      }}
    >
      Log
    </Tab>
    {more.map(one => (
      <Tab
        key={one.id}
        id={'g-tab-' + one.id}
        on={tab === one.id}
        choose={() => {
          pick(one.id);
        }}
        close={one.close}
        closes={one.closes}
        closeId={one.id === 'update' ? 'g-tab-close' : 'g-tab-close-' + one.id}
      >
        {one.label}
      </Tab>
    ))}
  </TabStrip>
);

/* what the tab of an update says: when it was */
export const UpdateTab = ({ when }: { when: string }): VNode => (
  <>
    Update Info: <time>{when}</time>
  </>
);

/* "Update Info": the commits that came in, the newest first, and the files that are another now, each as its coloured
   name followed in grey by its folder; summary says how many of each */
export const UpdateInfo = ({
  summary,
  rows,
  files,
}: {
  summary: string;
  rows: readonly IncomingRow[];
  files: ReadonlyArray<{ name: string; folder: string; vcs: Vcs }>;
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
          <RowNote>{file.folder}</RowNote>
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
  files: ReadonlyArray<{ name: string; folder: string; vcs: Vcs }>;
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
          <div
            class="sf-f g-file"
            data-f={at}
            onDblClick={() => {
              diff(at);
            }}
          >
            {ico('file', 'c-muted')}
            <span class={'mono nm v' + file.vcs}>{file.name}</span>
            <RowNote>{file.folder}</RowNote>
          </div>
        ))}
      </div>
    </div>
  );
};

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
        onScroll={event => {
          on.scrolled(event.currentTarget);
        }}
      >
        {rows.map(row => (
          <button
            class={'g-row' + (row.selected ? ' on' : '')}
            data-h={row.hash}
            onClick={() => {
              on.select(row.hash);
            }}
            onDblClick={() => {
              on.diff(row.hash);
            }}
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

/* What "Push Commits" shows before anything goes: on the left the line of the branch, where it goes on the remote,
   and the commits that go out under it; on the right the files of what is selected there, folder by folder with how
   many files each holds. The line is selected at first, and shows the files of all of the commits. filesOf gives the
   files of a commit by its place in the list, and of all of them for -1. */
export const PushForm = (props: {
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
  const { chosen, choose, define, branch, remote, remoteBranch, isNew, rows, filesOf, count } = usePushForm(props);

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
            onClick={() => {
              choose(-1);
            }}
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
              onClick={() => {
                choose(at);
              }}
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
                <RowNote>{count(group.files.length)}</RowNote>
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
