/* What the Shelf tab of the Commit tool window looks like, as a JetBrains IDE has it: a toolbar, and each shelved
   change as its name followed in grey by how many files it holds and when it was made, with its files under it, each
   as its coloured name followed in grey by its folder. What was unshelved or deleted is under "Recently Deleted".
   Beside it, what "Unshelve" asks. */
import type { VNode } from 'preact';
import { ico } from '../../ide-symbols/client/public';
import type { Shelved, ShelvedFile } from '../../../../core/client/common/tool/kit';
import { files, onRow, tool } from './commit.tsx';
import { KEYS, RowNote } from '../../../../core/client/common/tool/kit';

/* A row of the tab: a shelved change, a file of one, or "Recently Deleted" where it is neither. key names the row for
   as long as it is there; under says that it is under "Recently Deleted". */
export interface ShelfLine {
  readonly key: string;
  readonly shelved?: Shelved;
  readonly file?: ShelvedFile;
  readonly open: boolean;
  readonly under: boolean;
}
/* what the Shelf tab asks for */
export interface ShelfActions {
  select: (line: ShelfLine) => void;
  toggle: (line: ShelfLine) => void;
  menu: (line: ShelfLine, x: number, y: number) => void;
  /* a double click on a row */
  act: (line: ShelfLine) => void;
  key: (event: KeyboardEvent) => void;
  /* brings the selected row back, without asking */
  silently: () => void;
  unfold: (open: boolean) => void;
}

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/* lines are the rows that show and selected the key of the one that is selected; when words how long ago a shelved
   change was made */
export const Shelf = ({
  lines,
  selected,
  when,
  on,
}: {
  lines: readonly ShelfLine[];
  selected: string;
  when: (at: Date) => string;
  on: ShelfActions;
}): VNode => (
  <>
    <div class="cm-h">
      <span class="cm-tools">
        {tool(
          'sf-unshelve',
          'unshelve',
          `Unshelve Silently (${KEYS.unshelveSilently})`,
          on.silently,
          !lines.some(line => line.key === selected && line.shelved),
        )}
        {tool('sf-expand', 'unfold', 'Expand All', () => on.unfold(true))}
        {tool('sf-collapse', 'fold', 'Collapse All', () => on.unfold(false))}
      </span>
    </div>
    <div class="cm-list" role="tree" aria-label="Shelf" tabindex={0} onKeyDown={on.key}>
      {lines.map(line => (
        <div
          class={
            (line.file ? 'sf-f' : line.shelved ? 'sf-s' : 'sf-d') +
            (line.under ? ' sf-u' : '') +
            (line.key === selected ? ' sel' : '')
          }
          role="treeitem"
          aria-selected={line.key === selected}
          aria-expanded={line.file ? undefined : line.open}
          onClick={event => {
            if (onRow(event)) on.select(line);
          }}
          onDblClick={event => {
            if (onRow(event)) on.act(line);
          }}
          onContextMenu={event => {
            event.preventDefault();
            on.menu(line, event.clientX, event.clientY);
          }}
        >
          {line.file ? (
            <>
              {ico('file', 'c-muted')}
              <span class={'mono nm v' + line.file.vcs}>{nameOf(line.file.path)}</span>
              <RowNote>{folderOf(line.file.path)}</RowNote>
            </>
          ) : (
            <>
              <span class={'tw' + (line.open ? ' open' : '')} onClick={() => on.toggle(line)}>
                {ico('chev')}
              </span>
              {line.shelved ? (
                <>
                  <span>{line.shelved.name}</span>
                  <RowNote>
                    {[files(line.shelved.files.length), when(line.shelved.at)].filter(Boolean).join(', ')}
                  </RowNote>
                </>
              ) : (
                <span>Recently Deleted</span>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  </>
);

/* What "Unshelve" asks: the changelist the changes go to, one that is there, chosen or typed, or the name of a new
   one; whether it is the active one from then on; and whether what came back is taken off the shelf. */
export const UnshelveForm = ({ names, name }: { names: readonly string[]; name: string }): VNode => (
  <>
    <label for="us-n">Name</label>
    <input class="in" id="us-n" list="us-lists" value={name} autocomplete="off" />
    <datalist id="us-lists">
      {names.map(one => (
        <option value={one} />
      ))}
    </datalist>
    <label class="cm-opt">
      <input type="checkbox" id="us-a" />
      Set active
    </label>
    <label class="cm-opt">
      <input type="checkbox" id="us-rm" checked />
      Remove successfully applied files from the shelf
    </label>
  </>
);
/* what deleting a shelved change for good asks */
export const DeleteShelved = ({ name }: { name: string }): VNode => (
  <p>{`Delete ${name} from the shelf for good? It cannot be restored after that.`}</p>
);
