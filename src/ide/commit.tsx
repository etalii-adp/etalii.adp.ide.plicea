/* What the Commit tool window looks like, as a JetBrains IDE has it: the changelists with their changed files grouped
   by item and the files git does not track below them, each with a tick for whether it goes into the commit, and the
   message with its buttons. Beside it, what its dialogs ask. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import type { ChangedFile, Item, Vcs } from '../storage';
import { KEYS } from './keys';
import { KINDS } from './kinds';
import { crumbsOf } from './model';

/* a changelist as the tool window lists it, or the files git does not track */
export interface CommitList {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
  readonly unversioned: boolean;
  readonly groups: readonly { readonly item: Item; readonly files: readonly ChangedFile[] }[];
}
/* a row of the list: a changelist, an item in it, or a file of that item, each by its place */
export interface CommitRow {
  list: number;
  group?: number;
  file?: number;
}

/* what the Commit tool window asks for */
export interface CommitActions {
  tick: (row: CommitRow, on: boolean) => void;
  /* the menu of a row, at a point */
  menu: (row: CommitRow, x: number, y: number) => void;
  open: (itemId: string) => void;
  message: (text: string) => void;
  /* the messages committed with before, under a button */
  recent: (button: HTMLElement) => void;
  amend: (on: boolean) => void;
  commit: (push: boolean) => void;
  rollback: () => void;
  newList: () => void;
}

const files = (count: number): string => (count === 1 ? '1 file' : `${count} files`);

/* ticked says whether a file goes into the commit; picked is how many do. unavailable says why git cannot be asked,
   where it cannot, and operation what the repository is in the middle of. */
export const Commit = ({
  branch,
  operation,
  unavailable,
  lists,
  ticked,
  picked,
  message,
  amend,
  recent,
  on,
}: {
  branch: string;
  operation: string;
  unavailable: string;
  lists: readonly CommitList[];
  ticked: (list: CommitList, itemId: string, file: string) => boolean;
  picked: number;
  message: string;
  amend: boolean;
  recent: number;
  on: CommitActions;
}): VNode => {
  const all = lists.flatMap(list => list.groups.flatMap(group => group.files));
  const tracked = lists.some(list => !list.unversioned && list.groups.length);
  /* a tick over several files: on where each is in, and neither on nor off where some are */
  const box = (row: CommitRow, of: readonly boolean[], label: string): VNode => (
    <input
      type="checkbox"
      data-l={row.list}
      data-g={row.group}
      checked={of.length > 0 && of.every(Boolean)}
      indeterminate={of.some(Boolean) && !of.every(Boolean)}
      disabled={!of.length}
      aria-label={label}
      onChange={event => on.tick(row, event.currentTarget.checked)}
    />
  );
  const menu = (row: CommitRow) => (event: MouseEvent) => {
    event.preventDefault();
    on.menu(row, event.clientX, event.clientY);
  };
  return (
    <>
      <div class="cm-h">
        <span>
          {unavailable
            ? 'Changes'
            : `${operation ? operation + ' · ' : ''}Changes on ${branch} · ${picked} of ${all.length} files selected · grouped by item`}
        </span>
        <span class="cm-tools">
          <button
            class="ib"
            id="cm-rollback"
            title={`Rollback… (${KEYS.rollback})`}
            aria-label="Rollback…"
            disabled={!tracked}
            onClick={on.rollback}
          >
            {ico('rollback')}
          </button>
          <button
            class="ib"
            id="cm-newlist"
            title="New Changelist…"
            aria-label="New Changelist…"
            disabled={!!unavailable}
            onClick={on.newList}
          >
            {ico('plus')}
          </button>
        </span>
      </div>
      <div class="cm-list">
        {unavailable ? (
          <div class="hint">{unavailable}</div>
        ) : (
          <>
            {lists.map((list, l) => (
              <>
                <label
                  class={'cm-l' + (list.active ? ' on' : '')}

                  onContextMenu={menu({ list: l })}
                >
                  {box(
                    { list: l },
                    list.groups.flatMap(group => group.files.map(file => ticked(list, group.item.id, file.file))),
                    list.name,
                  )}
                  <span>{list.name}</span>
                  <small>{files(list.groups.reduce((sum, group) => sum + group.files.length, 0))}</small>
                </label>
                {list.groups.map((group, g) => (
                  <>
                    <label class="cm-g" onContextMenu={menu({ list: l, group: g })}>
                      {box(
                        { list: l, group: g },
                        group.files.map(file => ticked(list, group.item.id, file.file)),
                        group.item.name,
                      )}
                      {ico(group.item.icon || KINDS[group.item.kind].icon, 'c-' + KINDS[group.item.kind].colour)}
                      {/* the name opens the item, and does not tick the group it is the label of */}
                      <span
                        data-open={group.item.id}
                        onClick={event => {
                          event.preventDefault();
                          on.open(group.item.id);
                        }}
                      >
                        {group.item.name}
                      </span>
                      <small>
                        {crumbsOf(group.item)
                          .slice(1, -1)
                          .map(crumb => crumb.name)
                          .join(' › ')}
                      </small>
                    </label>
                    {group.files.map((file, f) => (
                      <label class="cm-f" onContextMenu={menu({ list: l, group: g, file: f })}>
                        <input
                          type="checkbox"
                          data-l={l}
                          data-g={g}
                          data-f={f}
                          checked={ticked(list, group.item.id, file.file)}
                          onChange={event => on.tick({ list: l, group: g, file: f }, event.currentTarget.checked)}
                        />
                        {ico('file', 'c-muted')}
                        <span class={'mono nm v' + file.vcs} title={file.was ? `Was ${file.was}` : undefined}>
                          {file.file}
                        </span>
                      </label>
                    ))}
                  </>
                ))}
              </>
            ))}
            {all.length ? '' : <div class="hint">{`Nothing to commit. Your working tree matches ${branch}.`}</div>}
          </>
        )}
      </div>
      <div class="cm-box">
        <div class="cm-opts">
          <label>
            <input
              type="checkbox"
              id="cm-amend"
              checked={amend}
              disabled={!!unavailable}
              onChange={event => on.amend(event.currentTarget.checked)}
            />
            Amend
          </label>
          <button
            class="ib"
            id="cm-recent"
            title="Commit Message History"
            aria-label="Commit Message History"
            disabled={!recent}
            onClick={event => on.recent(event.currentTarget)}
          >
            {ico('clock')}
          </button>
        </div>
        <textarea
          class="in"
          id="cm-msg"
          placeholder="Commit message"
          aria-label="Commit message"
          value={message}
          onInput={event => on.message(event.currentTarget.value)}
        />
        <div class="acts">
          {/* an amended commit may take no file: the last commit then gets another message */}
          <button class="btn pri" id="cm-go" disabled={!picked && !amend} onClick={() => on.commit(false)}>
            {amend ? 'Amend Commit' : 'Commit'}
          </button>
          <button class="btn" id="cm-push" disabled={!picked && !amend} onClick={() => on.commit(true)}>
            {amend ? 'Amend Commit and Push…' : 'Commit and Push…'}
          </button>
        </div>
      </div>
    </>
  );
};

/* what the dialog of a changelist asks: its name and, for a new one, whether it is the active one from then on */
export const ChangelistForm = ({ name, asksActive }: { name: string; asksActive: boolean }): VNode => (
  <>
    <label for="cl-n">Name</label>
    <input class="in" id="cl-n" value={name} autocomplete="off" />
    {asksActive ? (
      <label class="cm-opt">
        <input type="checkbox" id="cl-a" />
        Set active
      </label>
    ) : (
      ''
    )}
  </>
);

/* a file whose changes can be taken back: the item it is of, its path in that item's folder, and what git says of it */
export interface Rolled {
  readonly item: Item;
  readonly file: string;
  readonly vcs: Vcs;
}
/* what "Rollback…" asks: the files, each with a tick for whether its changes are taken back */
export const RollbackForm = ({ rolled }: { rolled: readonly Rolled[] }): VNode => (
  <>
    <p class="cm-ask">
      {rolled.length === 1
        ? 'The changes of this file are taken back: it is as the last commit has it.'
        : `The changes of these ${rolled.length} files are taken back: each is as the last commit has it.`}
    </p>
    <div class="cm-rb">
      {rolled.map((one, i) => (
        <label class="cm-f">
          <input type="checkbox" data-i={i} checked />
          {ico('file', 'c-muted')}
          <span class={'mono nm v' + one.vcs}>{one.file}</span>
          <small>{one.item.name}</small>
        </label>
      ))}
    </div>
  </>
);
