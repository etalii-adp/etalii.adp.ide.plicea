/* What the Git window looks like, with its tabs. */
import {
  type CommitShown,
  Drop,
  type GitActions,
  type GitTab,
  type Graph,
  type LogRow,
  type MoreTab,
  type RefRow,
} from '../git-shared';
import { type Item, RowNote, Sash, Tab, TabStrip, pressKeys } from '../../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { Ref } from './ref.tsx';
import { ico } from '../../../../ide-symbols/0.0.1/client/public';
import { KINDS, iconColour } from '../reach';
import { nonEmpty, present } from '../../../../../../core/platform/present';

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
                  {ico(
                    nonEmpty(node.icon) ?? present(KINDS[node.kind], 'KINDS[node.kind]').icon,
                    'c-' + iconColour(node),
                  )}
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
