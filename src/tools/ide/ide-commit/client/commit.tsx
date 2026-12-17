/* What the Commit tool window looks like, as a JetBrains IDE has it: a toolbar, the changelists with their changed files
   under the item each is of and the files git does not track below them, as a tree whose rows open and close, are
   selected by a click and have a tick each for whether they go into the commit, and the message with its buttons.
   Over it, where something is shelved, the tabs "Commit" and "Shelf". Beside it, what its dialogs ask. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../ide-symbols/client/public';
import { RowNote, Sash, Tab, TabStrip } from '../../../../core/client/common/tool/kit';
import type { ChangedFile, Item, Vcs } from '../../../../core/client/common/tool/kit';
import { KEYS } from '../../../../core/client/common/tool/kit';
import { iconColour, KINDS } from '../../ide-git/client/public';
import { crumbsOf } from '../../ide-git/client/public';

/* the files of an item that are changed in one changelist */
export interface CommitGroup {
  readonly item: Item;
  readonly files: readonly ChangedFile[];
}
/* a changelist as the tool window lists it, or the files git does not track */
export interface CommitList {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
  readonly unversioned: boolean;
  readonly groups: readonly CommitGroup[];
}
/* a row of the list: a changelist, an item in it, or a file of that item, each by its place */
export interface CommitRow {
  list: number;
  group?: number;
  file?: number;
}
/* A row as it shows: what it is of, whether a changelist or an item shows what is under it, and the ticks of its
   files. key names the row for as long as it is there. */
export interface CommitLine {
  readonly key: string;
  readonly row: CommitRow;
  readonly list: CommitList;
  readonly group?: CommitGroup;
  readonly file?: ChangedFile;
  readonly open: boolean;
  readonly ticks: readonly boolean[];
}
/* a file of an item, in a word that is the same wherever the file is listed */
export const fileKey = (itemId: string, file: string): string => itemId + '/' + file;

/* what the Commit tool window asks for */
export interface CommitActions {
  select: (row: CommitRow) => void;
  /* opens a changelist or an item, or closes it */
  toggle: (row: CommitRow) => void;
  tick: (row: CommitRow, on: boolean) => void;
  /* the menu of a row, at a point */
  menu: (row: CommitRow, x: number, y: number) => void;
  /* a double click on a row */
  act: (row: CommitRow) => void;
  /* a key that is pressed while the list has the keyboard */
  key: (event: KeyboardEvent) => void;
  message: (text: string) => void;
  /* the messages committed with before, under a button */
  recent: (button: HTMLElement) => void;
  amend: (on: boolean) => void;
  commit: (push: boolean) => void;
  rollback: () => void;
  /* shows the difference of the file that is selected */
  diff: () => void;
  /* asks what becomes of the files in conflict */
  resolve: () => void;
  /* sets the changes of the selected row aside, without asking */
  shelve: () => void;
  refresh: () => void;
  /* every row opened, or every row closed */
  unfold: (open: boolean) => void;
  /* the bar between the changes and the commit message is taken hold of */
  resize: (event: PointerEvent) => void;
}

export const files = (count: number): string => (count === 1 ? '1 file' : `${count} files`);
/* a button of a toolbar: an icon that says what it does where the pointer rests on it */
export const tool = (id: string, icon: string, label: string, action: () => void, disabled = false): VNode => (
  <button class="ib" id={id} title={label} aria-label={label} disabled={disabled} onClick={action}>
    {ico(icon)}
  </button>
);
/* a click on the tick or on the arrow of a row is not one on the row */
export const onRow = (event: MouseEvent): boolean =>
  !(event.target instanceof Element && event.target.closest('input, .tw'));

/* the tabs of the tool window, which are there once something is shelved */
export type CommitTab = 'commit' | 'shelf';
export const CommitTabs = ({ tab, pick }: { tab: CommitTab; pick: (tab: CommitTab) => void }): VNode => (
  <TabStrip label="Commit or shelf">
    {(
      [
        ['commit', 'Commit'],
        ['shelf', 'Shelf'],
      ] as const
    ).map(([id, label]) => (
      <Tab key={id} id={'cm-tab-' + id} on={tab === id} choose={() => pick(id)}>
        {label}
      </Tab>
    ))}
  </TabStrip>
);
/* a tick over several files: on where each is in, and neither on nor off where some are */
const Tick = ({
  of,
  label,
  change,
  at,
}: {
  of: readonly boolean[];
  label: string;
  change: (on: boolean) => void;
  at?: CommitRow;
}): VNode => (
  <input
    type="checkbox"
    data-l={at?.list}
    data-g={at?.group}
    data-f={at?.file}
    checked={of.length > 0 && of.every(Boolean)}
    indeterminate={of.some(Boolean) && !of.every(Boolean)}
    disabled={!of.length}
    aria-label={label}
    onChange={event => change(event.currentTarget.checked)}
  />
);
/* where an item is, as the levels over it */
const whereOf = (item: Item): string =>
  crumbsOf(item)
    .slice(1, -1)
    .map(crumb => crumb.name)
    .join(' › ');
/* Where a file that was renamed or moved was, after its name, as one change: a file that kept its name was moved from
   a folder, one that has another name was renamed from what it was. `was` is from the project's root folder. */
export function movedFrom(file: string, was: string): string {
  const slash = was.lastIndexOf('/');
  const name = was.slice(slash + 1);
  if (name !== file.slice(file.lastIndexOf('/') + 1)) return `renamed from ${was}`;
  return slash < 0 ? 'moved from the root folder' : `moved from ${was.slice(0, slash)}`;
}
/* what a row says after its tick: a changelist its name, an item its icon and name, each with how many files it
   holds, and a file its name in the colour of what git says of it */
const Said = ({ list, group, file }: { list: CommitList; group?: CommitGroup; file?: ChangedFile }): VNode =>
  file ? (
    <>
      {/* a file has the icon of the document, area, group or folder it is a file of, as that has in the Explorer */}
      {group
        ? ico(group.item.icon || KINDS[group.item.kind].icon, 'c-' + iconColour(group.item))
        : ico('file', 'c-muted')}
      <span class={'mono nm v' + file.vcs} title={file.was ? `Was ${file.was}` : undefined}>
        {file.file}
      </span>
      {file.was ? <RowNote>{movedFrom(file.file, file.was)}</RowNote> : null}
    </>
  ) : group ? (
    <>
      {ico(group.item.icon || KINDS[group.item.kind].icon, 'c-' + iconColour(group.item))}
      <span title={whereOf(group.item) || undefined}>{group.item.name}</span>
      <RowNote>{files(group.files.length)}</RowNote>
    </>
  ) : (
    <>
      <span>{list.name}</span>
      <RowNote>{files(list.groups.reduce((sum, one) => sum + one.files.length, 0))}</RowNote>
    </>
  );
const rowClass = (line: { list: CommitList; group?: CommitGroup; file?: ChangedFile }): string =>
  line.file ? 'cm-f' : line.group ? 'cm-g' : 'cm-l' + (line.list.active ? ' on' : '');

/* lines are the rows that show and selected the key of the one that is selected; picked is how many files go into
   the commit. unavailable says why git cannot be asked, where it cannot, operation what the repository is in the
   middle of, and conflicts how many files are in conflict. */
export const Commit = ({
  branch,
  operation,
  conflicts,
  unavailable,
  lines,
  selected,
  picked,
  message,
  amend,
  recent,
  box,
  on,
}: {
  /* how high the commit message is, in pixels */
  box: number;
  branch: string;
  operation: string;
  conflicts: number;
  unavailable: string;
  lines: readonly CommitLine[];
  selected: string;
  picked: number;
  message: string;
  amend: boolean;
  recent: number;
  on: CommitActions;
}): VNode => {
  const tracked = lines.some(line => !line.list.unversioned && line.ticks.length);
  const file = lines.some(line => line.key === selected && line.file);
  return (
    <>
      <div class="cm-h">
        <span class="cm-tools">
          {tool('cm-refresh', 'fetch', 'Refresh', on.refresh)}
          {tool('cm-rollback', 'rollback', `Rollback (${KEYS.rollback})`, on.rollback, !tracked)}
          {tool('cm-diff', 'diff', `Show Diff (${KEYS.diff})`, on.diff, !file)}
          {tool('cm-shelve', 'shelve', `Shelve Silently (${KEYS.shelveSilently})`, on.shelve, !lines.length)}
          {tool('cm-expand', 'unfold', 'Expand All', () => on.unfold(true), !lines.length)}
          {tool('cm-collapse', 'fold', 'Collapse All', () => on.unfold(false), !lines.length)}
        </span>
        {operation && !unavailable ? <span class="cm-op">{operation}</span> : ''}
      </div>
      {conflicts && !unavailable ? (
        <div class="cm-cf" id="cm-conflicts">
          <span>{`Merge Conflicts: ${files(conflicts)}`}</span>
          <button class="lnk" onClick={on.resolve}>
            Resolve
          </button>
        </div>
      ) : (
        ''
      )}
      <div class="cm-list" role="tree" aria-label="Changes" tabindex={0} onKeyDown={on.key}>
        {unavailable ? (
          <div class="hint">{unavailable}</div>
        ) : (
          <>
            {lines.map(line => (
              <div
                class={rowClass(line) + (line.key === selected ? ' sel' : '')}
                role="treeitem"
                aria-selected={line.key === selected}
                aria-expanded={line.file ? undefined : line.open}
                onClick={event => {
                  if (onRow(event)) on.select(line.row);
                }}
                onDblClick={event => {
                  if (onRow(event)) on.act(line.row);
                }}
                onContextMenu={event => {
                  event.preventDefault();
                  on.menu(line.row, event.clientX, event.clientY);
                }}
              >
                {line.file ? (
                  ''
                ) : (
                  <span class={'tw' + (line.open ? ' open' : '')} onClick={() => on.toggle(line.row)}>
                    {ico('chev')}
                  </span>
                )}
                <Tick
                  of={line.ticks}
                  label={line.file?.file ?? line.group?.item.name ?? line.list.name}
                  change={ticked => on.tick(line.row, ticked)}
                  at={line.row}
                />
                <Said list={line.list} group={line.group} file={line.file} />
              </div>
            ))}
            {lines.length ? '' : <div class="hint">{`Nothing to commit. Your working tree matches ${branch}.`}</div>}
          </>
        )}
      </div>
      <Sash id="cm-sash" row grab={on.resize} />
      <div class="cm-box" style={`--cm-msg:${box}px`}>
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
          placeholder="Commit Message"
          aria-label="Commit Message"
          value={message}
          onInput={event => on.message(event.currentTarget.value)}
        />
        <div class="acts">
          {/* an amended commit may take no file: the last commit then gets another message */}
          <button class="btn pri" id="cm-go" disabled={!picked && !amend} onClick={() => on.commit(false)}>
            {amend ? 'Amend Commit' : 'Commit'}
          </button>
          <button class="btn" id="cm-push" disabled={!picked && !amend} onClick={() => on.commit(true)}>
            {amend ? 'Amend Commit and Push' : 'Commit and Push'}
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
/* what "Move to Another Changelist" asks: a changelist that is there, chosen or typed, or the name of a new one, and
   whether it is the active one from then on */
export const MoveForm = ({ names, name }: { names: readonly string[]; name: string }): VNode => (
  <>
    <label for="mv-n">Name</label>
    <input class="in" id="mv-n" list="mv-lists" value={name} autocomplete="off" />
    <datalist id="mv-lists">
      {names.map(one => (
        <option value={one} />
      ))}
    </datalist>
    <label class="cm-opt">
      <input type="checkbox" id="mv-a" />
      Set active
    </label>
  </>
);

/* what deleting new files from disk asks: the files, by their paths, and that nothing brings them back */
export const DeleteNew = ({ files }: { files: readonly string[] }): VNode => (
  <>
    <p>
      {files.length === 1
        ? 'Delete this new file from disk? No commit has it, so it cannot be restored after that.'
        : `Delete these ${files.length} new files from disk? No commit has them, so they cannot be restored after that.`}
    </p>
    <ul class="cm-del mono">
      {files.map(file => (
        <li key={file}>{file}</li>
      ))}
    </ul>
  </>
);

/* a file whose changes can be taken back: the item it is of, its path in that item's folder, and what git says of it */
export interface Rolled {
  readonly item: Item;
  readonly file: string;
  readonly vcs: Vcs;
}
/* how a count of files reads by what git says of them; one that got another name counts as modified */
const COUNTED: readonly (readonly [string, readonly Vcs[]])[] = [
  ['added', ['A']],
  ['modified', ['M', 'R', 'C']],
  ['deleted', ['D']],
];
const keysOf = (groups: readonly CommitGroup[]): string[] =>
  groups.flatMap(group => group.files.map(file => fileKey(group.item.id, file.file)));
/* Changes as the tree the Commit tool window has, in a dialog, with a tick each for whether what the dialog does is
   done to it; the tick of a changelist and of an item is that of its files. */
const TickedChanges = ({
  lists,
  ticked,
  tick,
}: {
  lists: readonly CommitList[];
  ticked: ReadonlySet<string>;
  tick: (keys: readonly string[], on: boolean) => void;
}): VNode => (
  <div class="cm-rb">
    {lists.map(list => (
      <>
        <label class={rowClass({ list })}>
          <Tick
            of={keysOf(list.groups).map(key => ticked.has(key))}
            label={list.name}
            change={on => tick(keysOf(list.groups), on)}
          />
          <Said list={list} />
        </label>
        {list.groups.map(group => (
          <>
            <label class="cm-g">
              <Tick
                of={keysOf([group]).map(key => ticked.has(key))}
                label={group.item.name}
                change={on => tick(keysOf([group]), on)}
              />
              <Said list={list} group={group} />
            </label>
            {group.files.map(file => (
              <label class="cm-f">
                <input
                  type="checkbox"
                  data-k={fileKey(group.item.id, file.file)}
                  checked={ticked.has(fileKey(group.item.id, file.file))}
                  onChange={event => tick([fileKey(group.item.id, file.file)], event.currentTarget.checked)}
                />
                <Said list={list} group={group} file={file} />
              </label>
            ))}
          </>
        ))}
      </>
    ))}
  </div>
);
/* the ticks of such a tree, of which the ones that were asked for are on, and what changes them */
const useTicks = (
  asked: ReadonlySet<string>,
): [ReadonlySet<string>, (keys: readonly string[], on: boolean) => void] => {
  const [ticked, setTicked] = useState(asked);
  return [
    ticked,
    (keys, on) => setTicked(new Set([...[...ticked].filter(key => !keys.includes(key)), ...(on ? keys : [])])),
  ];
};

/* What "Shelve Changes" asks: every change, of which the ones that were asked for are ticked, and the name they are
   set aside under, which a JetBrains IDE asks for as a commit message. */
export const ShelveForm = ({
  lists,
  asked,
  name,
}: {
  lists: readonly CommitList[];
  asked: ReadonlySet<string>;
  name: string;
}): VNode => {
  const [ticked, tick] = useTicks(asked);
  return (
    <>
      <TickedChanges lists={lists} ticked={ticked} tick={tick} />
      <p class="cm-count">{ticked.size ? files(ticked.size) : 'No files selected'}</p>
      <label for="sh-n">Commit Message</label>
      <input class="in" id="sh-n" value={name} autocomplete="off" />
    </>
  );
};

/* What "Rollback" asks: every change, as the tree the Commit tool window has, with a tick for whether it is taken
   back, of which the ones that were asked for are ticked; how many that are; and whether a file that was added and
   never committed is deleted, where it otherwise stays as a file git does not track. */
export const RollbackForm = ({ lists, asked }: { lists: readonly CommitList[]; asked: ReadonlySet<string> }): VNode => {
  const [ticked, tick] = useTicks(asked);
  const [deletes, setDeletes] = useState(false);
  const every = lists.flatMap(list => list.groups.flatMap(group => group.files.map(file => ({ group, file }))));
  const counts = COUNTED.map(
    ([word, states]) =>
      [
        every.filter(one => states.includes(one.file.vcs) && ticked.has(fileKey(one.group.item.id, one.file.file)))
          .length,
        word,
      ] as const,
  ).filter(([count]) => count);
  const added = counts.some(([, word]) => word === 'added');
  return (
    <>
      <TickedChanges lists={lists} ticked={ticked} tick={tick} />
      <p class="cm-count">
        {counts.length ? counts.map(([count, word]) => <span>{`${count} ${word}`}</span>) : 'No files selected'}
      </p>
      <label class="cm-opt">
        <input
          type="checkbox"
          id="rb-del"
          disabled={!added}
          checked={added && deletes}
          onChange={event => setDeletes(event.currentTarget.checked)}
        />
        Delete local copies of added files
      </label>
    </>
  );
};
