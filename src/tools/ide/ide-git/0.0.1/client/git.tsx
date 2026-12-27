/* What the Git tool window looks like: the branches, the log with its filters and its graph, and the commit that is
   selected; beside the log, once an update brought something in, "Update Info". With them, what "Update Project"
   and "Git Reset" ask. */
import type { HistoryRow, IncomingRow } from './git-shared';
import { RowNote, type UpdateMethod, type Vcs } from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import { ico } from '../../../ide-symbols/0.0.1/client/public';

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
