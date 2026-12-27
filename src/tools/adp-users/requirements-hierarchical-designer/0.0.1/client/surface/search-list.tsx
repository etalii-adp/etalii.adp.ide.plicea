import type { VNode } from 'preact';
import { type SearchListProps, useSearchList } from './search-list';

/**
 * A list that is searched by typing, picks with Enter or a click, and - when its owner allows -
 * creates an item from text that matches none.
 *
 * It holds no choice of its own: what is chosen comes in as `selected` and a pick goes out as an
 * event, so the same list serves one value and several. It is a combobox over a listbox to
 * assistive technology, with the row the arrow keys are on announced as the active one.
 */
export function SearchList(props: SearchListProps): VNode {
  const { label, selected, placeholder = '' } = props;
  const { text, setText, setActive, listId, rows, current, choose, onKeyDown } = useSearchList(props);
  return (
    <div class="search-list">
      <input
        class="search-list-field"
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={rows.length > 0 ? `${listId}-${current}` : undefined}
        placeholder={placeholder}
        value={text}
        data-dialog-autofocus=""
        onInput={event => {
          setText(event.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <ul class="search-list-rows" id={listId} role="listbox" aria-label={label}>
        {rows.map((row, index) => {
          const id = `${listId}-${index}`;
          const isActive = index === current;
          if (row.kind === 'create') {
            return (
              <li
                key={`create:${row.made?.id ?? ''}`}
                id={id}
                class={`search-list-row search-list-create${isActive ? ' search-list-row-active' : ''}`}
                role="option"
                aria-selected="false"
                onMouseDown={event => {
                  event.preventDefault();
                }}
                onClick={() => {
                  choose(row);
                }}
              >
                <span class="mdi mdi-plus" aria-hidden="true" />
                <span>
                  {row.made === undefined ? `Create “${row.text}”` : `Create ${row.made.label} “${row.text}”`}
                </span>
              </li>
            );
          }
          const chosen = selected.includes(row.item.id);
          return (
            <li
              key={row.item.id}
              id={id}
              class={`search-list-row${isActive ? ' search-list-row-active' : ''}`}
              role="option"
              aria-selected={chosen}
              // The field keeps the focus: a click that took it would end whatever the list is part of.
              onMouseDown={event => {
                event.preventDefault();
              }}
              onClick={() => {
                choose(row);
              }}
            >
              <span class={`mdi ${chosen ? 'mdi-check' : 'mdi-blank'}`} aria-hidden="true" />
              <span>{row.item.label}</span>
            </li>
          );
        })}
        {rows.length === 0 && (
          <li class="search-list-empty" role="presentation">
            Nothing matches.
          </li>
        )}
      </ul>
    </div>
  );
}
