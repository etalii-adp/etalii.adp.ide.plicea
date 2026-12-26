/* What the Commit tool window looks like, as a JetBrains IDE has it: a toolbar, the changelists with their changed files
   under the item each is of and the files git does not track below them, under the repository they are of where there
   is more than one, as a tree whose rows open and close, are
   selected by a click and have a tick each for whether they go into the commit, and the message with its buttons.
   Over it, where something is shelved, the tabs "Commit" and "Shelf". Beside it, what its dialogs ask. */
import type { VNode } from 'preact';
import {
  type CommitList,
  byRepository,
  fileKey,
  files,
  keysOf,
  rowClass,
  useRollbackForm,
  useShelveForm,
} from './commit-shared';
import { Said, SaidOfRepository, Tick } from './commit-window.tsx';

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
