/* What pushing looks like, and what it asks where the remote is ahead. */
import type { ComponentChild, VNode } from 'preact';
import { type OutgoingFolder, type OutgoingRow, usePushForm } from '../git-shared';
import { ico } from '../../../../ide-symbols/0.0.1/client/public';
import { RowNote } from '../../../../../../core/client/common/tool/kit';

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
