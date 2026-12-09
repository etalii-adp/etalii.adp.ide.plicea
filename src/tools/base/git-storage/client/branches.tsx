/* What the Branches popup looks like, and what its commands ask. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../../core/client/common/tool/kit';
import type { MenuEntry, MenuItem } from '../../../../core/client/common/tool/kit';
import { MenuLine } from './reach';

/* One line under a heading of the popup: a branch or a tag with what can be done with it, or a folder of the branches
   whose names start as it is called. key says which it is, and under which folders it is. */
export interface BranchLine {
  key: string;
  label: string;
  depth: number;
  folder?: boolean;
  /* the branch that is checked out */
  current?: boolean;
  icon?: string;
  /* how many commits it has to take in and to push */
  hint?: string;
  actions?: MenuEntry[];
}
export interface BranchGroup {
  heading: string;
  lines: readonly BranchLine[];
}

/* The Branches popup: a field that keeps it to what holds its text, the commands, and the branches and tags under
   their headings. A folder opens and closes; one that is closed when the popup opens is named in closed. What is
   searched for shows whatever folder it is in. */
export const Branches = ({
  commands,
  groups,
  closed,
  choose,
}: {
  commands: readonly MenuItem[];
  groups: (query: string) => readonly BranchGroup[];
  closed: readonly string[];
  choose: (item: MenuItem) => void;
}): VNode => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState('');
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set(closed));
  const asked = query.trim().toLowerCase();
  const line = (key: string, item: MenuItem): VNode => (
    <MenuLine item={item} open={open === key} toggle={() => setOpen(open === key ? '' : key)} choose={choose} />
  );
  /* a line shows where no folder above it is closed */
  const hidden = (key: string): boolean => [...folded].some(folder => key.startsWith(folder + '/'));
  const found = groups(asked)
    .map(group => ({ ...group, lines: asked ? group.lines : group.lines.filter(one => !hidden(one.key)) }))
    .filter(group => group.lines.length);
  const offered = commands.filter(command => !asked || command.label.toLowerCase().includes(asked));
  return (
    <div class="menu branches" role="menu" aria-label="Git Branches">
      <div class="br-find">
        {ico('search', 'c-muted')}
        <input
          id="br-q"
          placeholder="Search for branches and actions"
          aria-label="Search for branches and actions"
          autocomplete="off"
          value={query}
          onInput={event => setQuery(event.currentTarget.value)}
        />
      </div>
      {offered.map((command, at) => line('c:' + at, command))}
      {found.map(group => (
        <>
          <div class="mhead">{group.heading}</div>
          {group.lines.map(one =>
            one.folder ? (
              <button
                class={'mi br-folder' + (folded.has(one.key) ? '' : ' unfolded')}
                role="menuitem"
                aria-expanded={!folded.has(one.key)}
                data-k={one.key}
                style={{ paddingLeft: 8 + one.depth * 16 + 'px' }}
                onClick={event => {
                  event.stopPropagation();
                  const next = new Set(folded);
                  if (!next.delete(one.key)) next.add(one.key);
                  setFolded(next);
                }}
              >
                <span class="lead">{ico('chev', 'br-turn')}</span>
                {ico('folder', 'c-muted')}
                <span>{one.label}</span>
              </button>
            ) : (
              line(one.key, {
                id: one.key,
                label: one.label,
                depth: one.depth,
                checked: one.current,
                icon: one.icon,
                hint: one.hint,
                submenu: one.actions,
              })
            ),
          )}
        </>
      ))}
      {!found.length && !offered.length ? <div class="mhead">Nothing found</div> : ''}
    </div>
  );
};

/* what "New Branch" asks: the name, and whether the branch is checked out; from says where it starts, where that is
   not what is checked out */
export const NewBranchForm = ({ from }: { from: string }): VNode => (
  <>
    {from ? <p>{`The branch starts at ${from}.`}</p> : ''}
    <label for="nb-n">New branch name</label>
    <input class="in mono" id="nb-n" autocomplete="off" spellcheck={false} />
    <label class="cm-opt">
      <input type="checkbox" id="nb-co" checked />
      Checkout branch
    </label>
  </>
);
/* what "Rename" asks */
export const RenameBranchForm = ({ name }: { name: string }): VNode => (
  <>
    <label for="rb-n">New branch name</label>
    <input class="in mono" id="rb-n" value={name} autocomplete="off" spellcheck={false} />
  </>
);
/* what "Checkout Tag or Revision" asks: a tag, a branch or the hash of a commit */
export const RevisionForm = ({ names }: { names: readonly string[] }): VNode => (
  <>
    <label for="rv-n">Enter reference (branch, tag) name or commit hash</label>
    <input class="in mono" id="rv-n" list="rv-names" autocomplete="off" spellcheck={false} />
    <datalist id="rv-names">
      {names.map(one => (
        <option value={one} />
      ))}
    </datalist>
  </>
);
/* What a checkout asks where local changes are in its way: the files, and whether the local changes are set aside and
   put back, or given up. */
export const InTheWay = ({ words, files }: { words: string; files: readonly string[] }): VNode => (
  <>
    <p>{words}</p>
    <div class="br-way" id="br-way" role="list" aria-label="Files in the way">
      {files.map(file => (
        <div class="sf-f" role="listitem">
          {ico('file', 'c-muted')}
          <span class="mono nm vM">{file}</span>
        </div>
      ))}
    </div>
    <p class="dlg-hint">
      Smart Checkout shelves your changes, checks out, and unshelves them. Force Checkout gives up all your local
      changes.
    </p>
  </>
);
