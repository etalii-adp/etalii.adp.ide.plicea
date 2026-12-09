/* What the Explorer looks like: its search field and the rows of the tree, what it adds to the header of its tool
   window, the icon picker and the dialog that links a repository. */
import type { VNode } from 'preact';
import { hit } from '../dom';
import { ico } from '../icons.tsx';
import type { IconChoice, IconGroup } from '../../../storage';
import { capital } from '../../../storage/text';
import { iconColour, KINDS } from './kinds';
import { asFile, disabledBy, disk, repositoryOf, storedAsFiles } from './model';
import { worstSeverity } from './severity';
import type { Item } from './types';
import type { Collaborator } from '../tool/contract';
import { Figure } from '../tool/presence.tsx';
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
/* what the Explorer asks for; an item is named by its id, and twisty says that the click was on the arrow that opens a
   row */
export interface ExplorerActions {
  search: (text: string) => void;
  click: (id: string, twisty: boolean) => void;
  menu: (id: string, x: number, y: number) => void;
  key: (event: KeyboardEvent) => void;
  /* a row is taken hold of to be moved, is over another row, which says whether it can go there, and is let go */
  drag: (id: string) => boolean;
  over: (id: string) => boolean;
  drop: (id: string) => void;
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
        if (!on.over(item.id)) return;
        event.preventDefault();
        event.currentTarget.classList.add('drop');
      }}
      onDragLeave={event => event.currentTarget.classList.remove('drop')}
      onDrop={event => {
        event.preventDefault();
        event.currentTarget.classList.remove('drop');
        on.drop(item.id);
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
        <span class="tag" title="This level has its own view setting">
          {item.mode}
        </span>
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

const Categories = ({ groups }: { groups: readonly IconGroup[] }): VNode => (
  <>
    {groups.map(([category]) => (
      <option>{category}</option>
    ))}
  </>
);

/* what the icon picker asks for: a search, a category or domain to keep to, the icon the pointer is over by its label,
   the first icon that was found, an icon by its name, where no name is the icon of the kind, and a colour for the
   icon by its name */
export interface IconActions {
  search: (query: string) => void;
  only: (category: string) => void;
  over: (label: string | null) => void;
  first: () => void;
  choose: (icon: string) => void;
  colour: (colour: string) => void;
}

/* The icon picker of an item: search, a choice of one category or domain, the icons that were found category by
   category, the colours an icon is drawn in, and the way back to the icon of its kind. note is the line under the
   icons: the icon the pointer is over, or the current one. colour is the colour its icon has now and ofKind the one of
   its kind, which is said at that colour. */
export const IconPicker = ({
  name,
  kind,
  count,
  general,
  domains,
  found,
  current,
  colours,
  colour,
  ofKind,
  query,
  only,
  note,
  on,
}: {
  name: string;
  kind: string;
  count: number;
  general: readonly IconGroup[];
  domains: readonly IconGroup[];
  found: readonly (readonly [category: string, icons: readonly IconChoice[]])[];
  current: string;
  colours: readonly string[];
  colour: string;
  ofKind: string;
  query: string;
  only: string;
  note: string;
  on: IconActions;
}): VNode => (
  <div
    class="menu ipick"
    onClick={event => {
      const button = hit(event, '[data-ic]');
      const swatch = hit(event, '[data-colour]');
      if (button) on.choose(button.dataset.ic ?? '');
      else if (swatch) on.colour(swatch.dataset.colour ?? '');
    }}
  >
    <div class="mhead">{`Icon for ${name}`}</div>
    <div class="ip-top">
      <input
        class="in"
        id="ip-q"
        placeholder={`Search ${count} icons`}
        aria-label="Search icons"
        autocomplete="off"
        onInput={event => on.search(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') on.first();
        }}
      />
      <select
        class="in"
        id="ip-cat"
        aria-label="Category or domain"
        onChange={event => on.only(event.currentTarget.value)}
      >
        <option value="">All categories</option>
        <optgroup label="General">
          <Categories groups={general} />
        </optgroup>
        <optgroup label="Domains">
          <Categories groups={domains} />
        </optgroup>
      </select>
    </div>
    <div
      class="ip-list"
      id="ip-list"
      onMouseOver={event => on.over(hit(event, '[data-ic]')?.title ?? null)}
      onMouseLeave={() => on.over(null)}
    >
      {found.length ? (
        found.map(([category, icons]) => (
          <>
            <h6>{category}</h6>
            <div class="icongrid">
              {icons.map(icon => (
                <button
                  class={'ib' + (icon.name === current ? ' on' : '')}
                  data-ic={icon.name}
                  title={icon.label}
                  aria-label={icon.label}
                >
                  {ico(icon.name)}
                </button>
              ))}
            </div>
          </>
        ))
      ) : (
        <div class="hint">{`No icon matches "${query}"${only ? ' in ' + only : ''}.`}</div>
      )}
    </div>
    <div class="ip-foot" id="ip-name">
      {note}
    </div>
    <div class="msep"></div>
    <div class="ip-colours" role="group" aria-label="Colour of the icon">
      <span>Colour</span>
      {colours.map(one => {
        const label = capital(one) + (one === ofKind ? `, the default for ${kind}` : '');
        return (
          <button class={'ib' + (one === colour ? ' on' : '')} data-colour={one} title={label} aria-label={label}>
            <i class={'c-' + one}></i>
          </button>
        );
      })}
    </div>
    <div class="msep"></div>
    <button class="mi" data-ic="">
      <span class="lead">{ico('reset')}</span>
      {`Use the default for ${kind}`}
    </button>
  </div>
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
