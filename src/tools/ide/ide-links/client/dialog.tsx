/* What the two dialogs of linking look like, alike (Link, and Edit › Link › Find Potential Duplicates): a filter
   field, the items in groups (by document, or by name), each with a link where it is linked already and the path of
   names above it under its name, and, where the items that are chosen are called differently, the name the linked
   item takes. Drawn again by dialog.ts whenever something changed; nothing here holds state. */
import type { VNode } from 'preact';
import { ico } from '../../ide-symbols/client/public';

/** One item of the list: what it is known by here, its name, what is said under it, whether it is linked already, and
    whether it is chosen; one that cannot be chosen says why. */
export interface LinkRow {
  readonly id: string;
  readonly name: string;
  readonly under: string;
  readonly linked: boolean;
  readonly chosen: boolean;
  readonly why?: string;
}
/** A group of the list: a document with its icon, or a name; and what is said beside it. */
export interface LinkGroup {
  readonly id: string;
  readonly title: string;
  readonly beside: string;
  readonly icon?: VNode;
  readonly rows: readonly LinkRow[];
}
export interface LinkActions {
  filter(text: string): void;
  choose(id: string): void;
  name(name: string): void;
}

/* hands the dialog the element it draws in, once it is in the page */
export const Mount = ({ found }: { found: (element: HTMLElement) => void }): VNode => (
  <div
    class="lk"
    ref={element => {
      if (element) found(element);
    }}
  />
);

export const LinkPicker = ({
  about,
  filtered,
  placeholder = 'Filter items',
  reading,
  empty,
  groups,
  many,
  names,
  name,
  why,
  on,
}: {
  /* what the dialog does, in a sentence */
  about: string;
  filtered: string;
  /* what the filter field says while it is empty */
  placeholder?: string;
  /* the items are still on their way */
  reading: boolean;
  /* what shows where no item is listed */
  empty: string;
  groups: readonly LinkGroup[];
  /* several items are chosen (check boxes), or one (radio buttons) */
  many: boolean;
  /* the names the linked item can take, where the items chosen are called differently, and the one chosen */
  names: readonly string[];
  name: string;
  /* why what is chosen cannot be linked */
  why: string;
  on: LinkActions;
}): VNode => (
  <>
    <div class="dlg-hint">{about}</div>
    <input
      class="in"
      id="lk-q"
      placeholder={placeholder}
      aria-label={placeholder}
      autocomplete="off"
      value={filtered}
      onInput={event => on.filter(event.currentTarget.value)}
    />
    <div class="lk-list" role="listbox" aria-label="Items" aria-multiselectable={many}>
      {reading ? (
        <div class="lk-none">Reading the items of the project</div>
      ) : groups.length ? (
        groups.map(group => (
          <section key={group.id} class="lk-group" data-group={group.id}>
            <h6>
              {group.icon}
              <span class="lk-title">{group.title}</span>
              {group.beside ? <span class="lk-beside">{group.beside}</span> : ''}
            </h6>
            {group.rows.map(row => (
              <label
                key={row.id}
                class={'lk-row' + (row.chosen ? ' on' : '') + (row.why ? ' dis' : '')}
                data-row={row.id}
                title={row.why}
              >
                <input
                  type={many ? 'checkbox' : 'radio'}
                  name="lk-item"
                  checked={row.chosen}
                  disabled={!!row.why}
                  onChange={() => on.choose(row.id)}
                />
                <span class="lk-what">
                  <span class="lk-name">
                    {row.name}
                    {row.linked ? (
                      <span class="lk-linked" title="Linked">
                        {ico('link')}
                      </span>
                    ) : (
                      ''
                    )}
                  </span>
                  {row.under ? <span class="lk-under">{row.under}</span> : ''}
                </span>
              </label>
            ))}
          </section>
        ))
      ) : (
        <div class="lk-none">{empty}</div>
      )}
    </div>
    {names.length > 1 ? (
      <fieldset class="lk-names">
        <legend>Name of the linked item</legend>
        {names.map(one => (
          <label key={one} class="lk-choice">
            <input type="radio" name="lk-name" checked={one === name} onChange={() => on.name(one)} />
            {one}
          </label>
        ))}
      </fieldset>
    ) : (
      ''
    )}
    {why ? <div class="lk-why">{why}</div> : ''}
  </>
);
