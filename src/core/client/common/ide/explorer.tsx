/* What the Explorer looks like: its search field and the rows of the tree, what it adds to the header of its tool
   window and the dialog that links a repository. The icon picker is ide-symbols' (src/tools/ide/ide-symbols/client/picker.tsx). */
import type { VNode } from 'preact';
import { hit } from '../dom';
import { ico } from '../symbols';
import { iconColour, KINDS } from './kinds';
import { asFile, disabledBy, disk, repositoryOf, storedAsFiles } from './model';
import { worstSeverity } from './severity';
import type { Item } from './types';
import type { Collaborator } from '../tool/contract';
import { Figure } from '../tool/presence.tsx';
import { RowNote } from '../tool/shared/row-note.tsx';
import { gitPart } from './given-parts';

/* a row of the tree: an item at its depth, whether it has rows under it and whether those show */
export interface TreeLine {
  item: Item;
  depth: number;
  has: boolean;
  open: boolean;
}
/* The name that is being typed in the tree: what was typed so far, and why the storage refused it when it did. done
   ends the typing, and takes the name when it says so; left is the field losing the focus. */
export interface Naming {
  item: Item;
  draft: string;
  refused: string | null;
  typed: (draft: string) => void;
  done: (apply: boolean) => void;
  left: () => void;
}
/* where a dragged row goes when it is let go over another: into it, or before or after it in its level */
export type Place = 'into' | 'before' | 'after';
const DROPS = ['drop', 'drop-before', 'drop-after'];
/* how far down a row the pointer is, 0 at its top and 1 at its bottom */
const depthIn = (event: DragEvent): number => {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  return box.height ? (event.clientY - box.top) / box.height : 0.5;
};

/* what the Explorer asks for; an item is named by its id, and twisty says that the click was on the arrow that opens a
   row */
export interface ExplorerActions {
  search: (text: string) => void;
  click: (id: string, twisty: boolean) => void;
  menu: (id: string, x: number, y: number) => void;
  key: (event: KeyboardEvent) => void;
  /* a row is taken hold of to be moved, is over another row, which says where it would go there (nothing where it
     cannot), by how far down that row the pointer is, and is let go */
  drag: (id: string) => boolean;
  over: (id: string, y: number) => Place | null;
  drop: (id: string, y: number) => void;
  /* how many take part in an item that this page shares with others, and 0 for one it does not (spec 102) */
  shared: (item: Item) => number;
  /* the others who look at an item now, where several documents are shared together */
  looking: (item: Item) => readonly Collaborator[];
  /* the tree was scrolled */
  scroll: () => void;
}

const Row = ({
  line: { item, depth, has, open },
  selected,
  naming,
  on,
}: {
  line: TreeLine;
  selected: boolean;
  naming: Naming | null;
  on: ExplorerActions;
}): VNode => {
  const isFile = !item.pseudo && asFile(item);
  const box = item.children || (!item.pseudo && storedAsFiles(item));
  const icon = item.pseudo
    ? item.entries
      ? 'folder'
      : 'file'
    : isFile
      ? box
        ? 'folder'
        : 'file'
      : item.icon || KINDS[item.kind].icon;
  const severity = item.pseudo ? null : worstSeverity(item);
  /* what git says of an item, its status and the branch of a linked repository, only where a tool holds git (page-parts.ts) */
  const git = !!gitPart();
  const disabled = disabledBy(item);
  return (
    <div
      class={'row' + (selected ? ' sel' : '') + (item.ignored ? ' ign' : '') + (disabled ? ' dis' : '')}
      title={disabled ? `Disabled until this is repaired: ${disabled.message}` : undefined}
      data-id={item.id}
      style={`--d:${depth}`}
      role="treeitem"
      onClick={event => {
        if (!hit(event, '.rn')) on.click(item.id, !!hit(event, '.tw'));
      }}
      onContextMenu={event => {
        event.preventDefault();
        on.menu(item.id, event.clientX, event.clientY);
      }}
      draggable={!item.pseudo && !!item.parent ? true : undefined}
      onDragStart={event => {
        if (!on.drag(item.id)) event.preventDefault();
        else event.dataTransfer?.setData('text/plain', item.name);
      }}
      onDragOver={event => {
        const place = on.over(item.id, depthIn(event));
        event.currentTarget.classList.remove(...DROPS);
        if (!place) return;
        event.preventDefault();
        event.currentTarget.classList.add(place === 'into' ? 'drop' : 'drop-' + place);
      }}
      onDragLeave={event => event.currentTarget.classList.remove(...DROPS)}
      onDrop={event => {
        event.preventDefault();
        event.currentTarget.classList.remove(...DROPS);
        on.drop(item.id, depthIn(event));
      }}
    >
      <span class={'tw' + (open ? ' open' : '')}>{has ? ico('chev') : ''}</span>
      {ico(icon, 'c-' + iconColour(item))}
      {naming ? (
        /* a key typed in the name is no key for the tree */
        <input
          class={'in rn' + (naming.refused === null ? '' : ' bad')}
          id="rn"
          value={naming.draft}
          aria-label="Name"
          onKeyDown={event => {
            event.stopPropagation();
            if (event.key === 'Enter') naming.done(true);
            if (event.key === 'Escape') naming.done(false);
          }}
          onBlur={naming.left}
          onInput={event => naming.typed(event.currentTarget.value)}
        />
      ) : (
        <span class={'nm' + (git && item.vcs ? ' v' + item.vcs : '') + (isFile || item.pseudo ? ' mono' : '')}>
          {item.pseudo ? item.name : isFile ? disk(item) : item.name}
        </span>
      )}
      {item.link ? (
        <span class="ref" title={'Linked repository ' + repositoryOf(item.link)}>
          {ico('link')}
          {git ? item.link.ref : ''}
        </span>
      ) : (
        ''
      )}
      {item.mode ? (
        <RowNote boxed title="This level has its own view setting">
          {item.mode}
        </RowNote>
      ) : (
        ''
      )}
      {on.shared(item) ? (
        <span class="co-shared" data-shared={on.shared(item)} title={`Shared, ${on.shared(item)} taking part`}>
          {ico('people')}
        </span>
      ) : (
        ''
      )}
      {on.looking(item).length ? (
        <span
          class="co-here"
          data-here={on
            .looking(item)
            .map(one => one.name)
            .join(',')}
        >
          {on.looking(item).map(one => (
            <span key={one.id} class={'co-here-one' + (one.away ? ' away' : '')} title={`${one.name} looks here`}>
              <Figure figure={one.figure} colour={one.colour} size={16} />
            </span>
          ))}
        </span>
      ) : (
        ''
      )}
      {severity ? <span class={'dot ' + severity} title={`Has ${severity}s`}></span> : ''}
    </div>
  );
};

/* the search field, and the tree as the rows that show, with the selected item and the name that is being typed; why a
   name was refused shows under its row. Of a tree that is too large to draw whole, lines are the rows that are drawn,
   and above and below say how high the rows before and after them are. */
export const Explorer = ({
  lines,
  above,
  below,
  selected,
  naming,
  on,
}: {
  lines: readonly TreeLine[];
  above: number;
  below: number;
  selected: Item;
  naming: Naming | null;
  on: ExplorerActions;
}): VNode => (
  <>
    <div class="ex-q">
      <input
        autocomplete="off"
        class="in"
        id="ex-q"
        placeholder="Search items"
        aria-label="Search items"
        onInput={event => on.search(event.currentTarget.value)}
      />
    </div>
    <div class="tree" id="tree" tabindex={0} role="tree" aria-label="Explorer" onKeyDown={on.key} onScroll={on.scroll}>
      {above ? <div key="above" style={'height:' + above + 'px'} /> : null}
      {lines.flatMap(line => {
        const named = naming?.item === line.item ? naming : null;
        return [
          <Row key={line.item.id} line={line} selected={line.item === selected} naming={named} on={on} />,
          named && named.refused !== null ? (
            <div key="refused" class="rnerr" style={`--d:${line.depth}`}>
              {named.refused}
            </div>
          ) : null,
        ];
      })}
      {below ? <div key="below" style={'height:' + below + 'px'} /> : null}
    </div>
  </>
);

/* what the Explorer adds to the header of its tool window */
export const ExplorerButtons = ({ locate, collapse }: { locate: () => void; collapse: () => void }): VNode => (
  <>
    <button class="ib" id="ex-loc" title="Select the open document" onClick={locate}>
      {ico('target')}
    </button>
    <button class="ib" id="ex-col" title="Collapse all" onClick={collapse}>
      {ico('collapse')}
    </button>
  </>
);

/* what the dialog that moves an item asks: the level it goes to, of those that take it, each by the names of the levels
   above it */
export const MoveItem = ({
  levels,
  from,
}: {
  levels: readonly (readonly [id: string, trail: string])[];
  from: string;
}): VNode => (
  <>
    <label for="mv-to">To</label>
    <select class="in" id="mv-to">
      {levels.map(([id, trail]) => (
        <option value={id} selected={id === from}>
          {trail}
        </option>
      ))}
    </select>
  </>
);

/* what Rename File and New File ask: a name on disk, with its ending */
export const FileName = ({ name }: { name: string }): VNode => (
  <>
    <label for="fn-n">Name on disk</label>
    <input class="in mono" id="fn-n" value={name} placeholder="As notes.md" spellcheck={false} />
  </>
);

/* what the dialog that links a repository asks, filled in with what the storage suggests */
export const LinkRepository = ({
  offer,
}: {
  offer: { repo: string; name: string; refs: readonly string[] };
}): VNode => (
  <>
    <label for="lr-u">Repository</label>
    <input class="in mono" id="lr-u" value={offer.repo} placeholder=". for the repository this project is in" />
    <label for="lr-f">Root folder</label>
    <input class="in mono" id="lr-f" placeholder="The folder of the project in it, as docs/handbook" />
    <label for="lr-n">Show as</label>
    <input class="in" id="lr-n" value={offer.name} />
    <label for="lr-r">Branch or tag</label>
    {offer.refs.length ? (
      <select class="in" id="lr-r">
        {offer.refs.map(ref => (
          <option>{ref}</option>
        ))}
      </select>
    ) : (
      <input class="in mono" id="lr-r" />
    )}
  </>
);
