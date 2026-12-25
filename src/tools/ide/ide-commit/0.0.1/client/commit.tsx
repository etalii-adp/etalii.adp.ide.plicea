/* What the Commit tool window looks like, as a JetBrains IDE has it: a toolbar, the changelists with their changed files
   under the item each is of and the files git does not track below them, under the repository they are of where there
   is more than one, as a tree whose rows open and close, are
   selected by a click and have a tick each for whether they go into the commit, and the message with its buttons.
   Over it, where something is shelved, the tabs "Commit" and "Shelf". Beside it, what its dialogs ask. */
import type { VNode } from 'preact';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import {
  RowNote,
  Sash,
  Tab,
  TabStrip,
  type ChangedFile,
  KEYS,
  keyScope,
} from '../../../../../core/client/common/tool/kit';
import { iconColour, KINDS } from '../../../ide-git/0.0.1/client/public';
import {
  type CommitGroup,
  type CommitList,
  type CommitRow,
  type CommitLine,
  fileKey,
  type CommitActions,
  files,
  onRow,
  type CommitTab,
  whereOf,
  movedFrom,
  rowClass,
  keysOf,
  useCommit,
  useShelveForm,
  useRollbackForm,
  byRepository,
  countOf,
} from './commit-shared';

/* a button of a toolbar: an icon that says what it does where the pointer rests on it */
export const tool = (id: string, icon: string, label: string, action: () => void, disabled = false): VNode => (
  <button class="ib" id={id} title={label} aria-label={label} disabled={disabled} onClick={action}>
    {ico(icon)}
  </button>
);

export const CommitTabs = ({ tab, pick }: { tab: CommitTab; pick: (tab: CommitTab) => void }): VNode => (
  <TabStrip label="Commit or shelf">
    {(
      [
        ['commit', 'Commit'],
        ['shelf', 'Shelf'],
      ] as const
    ).map(([id, label]) => (
      <Tab
        key={id}
        id={'cm-tab-' + id}
        on={tab === id}
        choose={() => {
          pick(id);
        }}
      >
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
    data-r={at?.repository ? at.list : undefined}
    data-l={at?.repository ? undefined : at?.list}
    data-g={at?.group}
    data-f={at?.file}
    checked={of.length > 0 && of.every(Boolean)}
    indeterminate={of.some(Boolean) && !of.every(Boolean)}
    disabled={!of.length}
    aria-label={label}
    onChange={event => {
      change(event.currentTarget.checked);
    }}
  />
);

/* what the row of a repository says after its tick: its name, and how many files are changed in it */
const SaidOfRepository = ({ name, count }: { name: string; count: number }): VNode => (
  <>
    {ico('branch', 'c-muted')}
    <span>{name}</span>
    <RowNote>{files(count)}</RowNote>
  </>
);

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
      <RowNote>{files(countOf([list]))}</RowNote>
    </>
  );

/* lines are the rows that show and selected the key of the one that is selected; picked is how many files go into
   the commit. unavailable says why git cannot be asked, where it cannot, operation what the repository is in the
   middle of, and conflicts how many files are in conflict. */
export const Commit = (props: {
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
  const {
    tracked,
    file,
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
  } = useCommit(props);

  return (
    <>
      <div class="cm-h">
        <span class="cm-tools">
          {tool('cm-refresh', 'fetch', 'Refresh', on.refresh)}
          {tool('cm-rollback', 'rollback', `Rollback (${KEYS.rollback})`, on.rollback, !tracked)}
          {tool('cm-diff', 'diff', `Show Diff (${KEYS.diff})`, on.diff, !file)}
          {tool('cm-shelve', 'shelve', `Shelve Silently (${KEYS.shelveSilently})`, on.shelve, !lines.length)}
          {tool(
            'cm-expand',
            'unfold',
            'Expand All',
            () => {
              on.unfold(true);
            },
            !lines.length,
          )}
          {tool(
            'cm-collapse',
            'fold',
            'Collapse All',
            () => {
              on.unfold(false);
            },
            !lines.length,
          )}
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
      <div class="cm-list" role="tree" aria-label="Changes" tabindex={0} ref={keyScope(on.keys)}>
        {unavailable ? (
          <div class="hint">{unavailable}</div>
        ) : (
          <>
            {/* each row keeps its own element by its key: a file that gets its first change adds rows over others, whose
                elements would otherwise become those of other rows, with their arrows turning */}
            {lines.map(line => (
              <div
                key={line.key}
                class={rowClass(line) + (line.key === selected ? ' sel' : '')}
                role="treeitem"
                tabIndex={-1}
                aria-selected={line.key === selected}
                aria-expanded={line.file ? undefined : line.open}
                onClick={event => {
                  if (onRow(event)) {
                    on.select(line.row);
                  }
                }}
                onDblClick={event => {
                  if (onRow(event)) {
                    on.act(line.row);
                  }
                }}
                onContextMenu={event => {
                  event.preventDefault();
                  on.menu(line.row, event.clientX, event.clientY);
                }}
              >
                {line.file ? (
                  ''
                ) : (
                  <span
                    class={'tw' + (line.open ? ' open' : '')}
                    aria-hidden="true"
                    onClick={() => {
                      on.toggle(line.row);
                    }}
                  >
                    {ico('chev')}
                  </span>
                )}
                <Tick
                  of={line.ticks}
                  label={
                    line.repository
                      ? (line.list.repository ?? '')
                      : (line.file?.file ??
                        line.group?.item.name ??
                        line.list.name + (line.list.repository ? ` of ${line.list.repository}` : ''))
                  }
                  change={ticked => {
                    on.tick(line.row, ticked);
                  }}
                  at={line.row}
                />
                {line.repository ? (
                  <SaidOfRepository name={line.list.repository ?? ''} count={line.ticks.length} />
                ) : (
                  <Said list={line.list} group={line.group} file={line.file} />
                )}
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
              onChange={event => {
                on.amend(event.currentTarget.checked);
              }}
            />
            Amend
          </label>
          <button
            class="ib"
            id="cm-recent"
            title="Commit Message History"
            aria-label="Commit Message History"
            disabled={!recent}
            onClick={event => {
              on.recent(event.currentTarget);
            }}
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
          onInput={event => {
            on.message(event.currentTarget.value);
          }}
        />
        <div class="acts">
          {/* an amended commit may take no file: the last commit then gets another message */}
          <button
            class="btn pri"
            id="cm-go"
            disabled={!picked && !amend}
            onClick={() => {
              on.commit(false);
            }}
          >
            {amend ? 'Amend Commit' : 'Commit'}
          </button>
          <button
            class="btn"
            id="cm-push"
            disabled={!picked && !amend}
            onClick={() => {
              on.commit(true);
            }}
          >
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
    <label htmlFor="cl-n">Name</label>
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
    <label htmlFor="mv-n">Name</label>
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

/* Changes as the tree the Commit tool window has, in a dialog, with a tick each for whether what the dialog does is
   done to it; the tick of a repository, of a changelist and of an item is that of its files. */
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
    {byRepository(lists).map(part => {
      const under = part.repository !== undefined;
      const keys = part.lists.flatMap(one => keysOf(one.list.groups));
      return (
        <>
          {under ? (
            <label class="cm-r">
              <Tick
                of={keys.map(key => ticked.has(key))}
                label={part.repository ?? ''}
                change={on => {
                  tick(keys, on);
                }}
              />
              <SaidOfRepository name={part.repository ?? ''} count={keys.length} />
            </label>
          ) : null}
          {part.lists.map(({ list }) => (
            <TickedList list={list} under={under} ticked={ticked} tick={tick} />
          ))}
        </>
      );
    })}
  </div>
);

/* a changelist of that tree, with its items and their files */
const TickedList = ({
  list,
  under,
  ticked,
  tick,
}: {
  list: CommitList;
  under: boolean;
  ticked: ReadonlySet<string>;
  tick: (keys: readonly string[], on: boolean) => void;
}): VNode => (
  <>
    <label class={rowClass({ list, under })}>
      <Tick
        of={keysOf(list.groups).map(key => ticked.has(key))}
        label={list.name + (list.repository ? ` of ${list.repository}` : '')}
        change={on => {
          tick(keysOf(list.groups), on);
        }}
      />
      <Said list={list} />
    </label>
    {list.groups.map(group => (
      <>
        <label class={rowClass({ list, group, under })}>
          <Tick
            of={keysOf([group]).map(key => ticked.has(key))}
            label={group.item.name}
            change={on => {
              tick(keysOf([group]), on);
            }}
          />
          <Said list={list} group={group} />
        </label>
        {group.files.map(file => (
          <label class={rowClass({ list, group, file, under })}>
            <input
              type="checkbox"
              data-k={fileKey(group.item.id, file.file)}
              checked={ticked.has(fileKey(group.item.id, file.file))}
              onChange={event => {
                tick([fileKey(group.item.id, file.file)], event.currentTarget.checked);
              }}
            />
            <Said list={list} group={group} file={file} />
          </label>
        ))}
      </>
    ))}
  </>
);

/* What "Shelve Changes" asks: every change, of which the ones that were asked for are ticked, and the name they are
   set aside under, which a JetBrains IDE asks for as a commit message. */
export const ShelveForm = (props: {
  lists: readonly CommitList[];
  asked: ReadonlySet<string>;
  name: string;
}): VNode => {
  const { ticked, tick, lists, name } = useShelveForm(props);

  return (
    <>
      <TickedChanges lists={lists} ticked={ticked} tick={tick} />
      <p class="cm-count">{ticked.size ? files(ticked.size) : 'No files selected'}</p>
      <label htmlFor="sh-n">Commit Message</label>
      <input class="in" id="sh-n" value={name} autocomplete="off" />
    </>
  );
};

/* What "Rollback" asks: every change, as the tree the Commit tool window has, with a tick for whether it is taken
   back, of which the ones that were asked for are ticked; how many that are; and whether a file that was added and
   never committed is deleted, where it otherwise stays as a file git does not track. */
export const RollbackForm = (props: { lists: readonly CommitList[]; asked: ReadonlySet<string> }): VNode => {
  const { ticked, tick, deletes, setDeletes, counts, added, lists } = useRollbackForm(props);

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
          onChange={event => {
            setDeletes(event.currentTarget.checked);
          }}
        />
        Delete local copies of added files
      </label>
    </>
  );
};
