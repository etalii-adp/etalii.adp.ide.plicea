import { focused } from './events';
import { ITEM_PREFIX } from './filter-query';
import { SortMenu } from './sort-menu.tsx';
import { type FilterBarProps, useFilterBar } from './filter-bar';

/**
 * The bar above the page that narrows and sorts it (FR-019, FR-020, FR-048): a query typed in the notation of DESL
 * section 7.7.3, applied as it is typed, the sort menu, and the filters the document stores, each applied by picking it.
 * The applied query is stored under a name, and the stored filter it is renamed or removed; those three are gestures, the
 * rest writes nothing (FR-049). The word being typed is completed from a list under the field: the labels' members with
 * their prefixes, the prefixes, and the sort keys; Tab or Enter takes the one marked, a click any.
 */
export function FilterBar(props: FilterBarProps) {
  const { text, onChange, sort, onSort, sortKeys, stored, filters, shown, total, canEdit, onGesture, labels } = props;
  const {
    naming,
    name,
    setName,
    applied,
    operations,
    field,
    setCaret,
    setActive,
    setDismissed,
    offered,
    marked,
    complete,
    onQueryKey,
    track,
    startNaming,
    commitName,
    onNameKey,
  } = useFilterBar(props);
  return (
    <div class="hs-filter-bar" role="search" aria-label="Narrow and sort">
      <span class="mdi mdi-filter-variant" aria-hidden="true" />
      <span class="hs-filter-field">
        <input
          ref={field}
          type="search"
          class="hs-filter-query"
          aria-label="Filter"
          aria-autocomplete="list"
          aria-controls="hs-filter-completions"
          aria-activedescendant={offered.length > 0 ? `hs-filter-completion-${marked}` : undefined}
          placeholder={[...labels.map(label => `${label.prefix}name`), `${ITEM_PREFIX}back*`].join(' ')}
          value={text}
          spellcheck={false}
          autoComplete="off"
          onInput={event => {
            onChange(event.currentTarget.value);
            setCaret(event.currentTarget.selectionStart ?? event.currentTarget.value.length);
            setActive(0);
            setDismissed(false);
          }}
          onKeyDown={onQueryKey}
          onKeyUp={track}
          onClick={track}
          onFocus={track}
          onBlur={() => setCaret(null)}
        />
        {offered.length > 0 && (
          <ul id="hs-filter-completions" class="hs-filter-completions" role="listbox" aria-label="Completions">
            {offered.map((completion, at) => (
              <li
                key={completion.word}
                id={`hs-filter-completion-${at}`}
                role="option"
                aria-selected={at === marked}
                class={`hs-filter-completion${at === marked ? ' hs-filter-completion-active' : ''}`}
                // Pressed before the field loses the focus, so the field keeps it and the word is taken.
                onPointerDown={event => {
                  event.preventDefault();
                  complete(completion.word);
                }}
                onPointerEnter={() => setActive(at)}
              >
                <span class="hs-filter-completion-word">{completion.word}</span>
                <span class="hs-filter-completion-hint">{completion.hint}</span>
              </li>
            ))}
          </ul>
        )}
      </span>
      <SortMenu keys={sortKeys} value={sort} onChange={onSort} />
      {stored.length > 0 && (
        <select
          aria-label="Stored filters"
          class="hs-stored-filters"
          value={applied?.id ?? ''}
          onInput={event => {
            const filter = stored.find(candidate => candidate.id === event.currentTarget.value);
            if (filter !== undefined) {
              onChange(filter.query);
            }
          }}
        >
          <option value="">Stored filters</option>
          {stored.map(filter => (
            <option key={filter.id} value={filter.id}>
              {filter.name}
            </option>
          ))}
        </select>
      )}
      {naming !== null ? (
        <input
          type="text"
          class="hs-filter-name"
          aria-label={naming.kind === 'store' ? 'Name of the filter' : `New name of ${naming.filter.name}`}
          placeholder="Name"
          // The field opens on a press of its button, for typing at once.
          ref={focused}
          value={name}
          onInput={event => setName(event.currentTarget.value)}
          onKeyDown={onNameKey}
          onBlur={commitName}
        />
      ) : (
        canEdit && (
          <>
            {text.trim() !== '' && applied === undefined && (
              <button
                type="button"
                class="hs-filter-button"
                onClick={() => startNaming({ kind: 'store' })}
                title="Store this filter under a name"
              >
                <span class="mdi mdi-bookmark-plus-outline" aria-hidden="true" /> Store
              </button>
            )}
            {applied !== undefined && (
              <>
                <button
                  type="button"
                  class="hs-filter-button"
                  aria-label={`Rename ${applied.name}`}
                  title="Rename"
                  onClick={() => startNaming({ kind: 'rename', filter: applied })}
                >
                  <span class="mdi mdi-pencil-outline" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="hs-filter-button"
                  aria-label={`Remove ${applied.name}`}
                  title="Remove"
                  onClick={() => onGesture(operations.remove, applied.id, {})}
                >
                  <span class="mdi mdi-bookmark-remove-outline" aria-hidden="true" />
                </button>
              </>
            )}
          </>
        )
      )}
      {text !== '' && (
        <button
          type="button"
          class="hs-filter-button"
          aria-label="Clear the filter"
          title="Clear"
          onClick={() => onChange('')}
        >
          <span class="mdi mdi-close" aria-hidden="true" />
        </button>
      )}
      <span class="hs-filter-count" role="status">
        {shown === total ? `${total} ${filters.entries}` : `${shown} of ${total} ${filters.entries}`}
      </span>
    </div>
  );
}
