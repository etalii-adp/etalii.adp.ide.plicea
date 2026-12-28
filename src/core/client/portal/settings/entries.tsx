/* A setting that is a list of entries (ToolSetting.columns), as the endpoints of OSM Overpass: a row of fields for each
   entry, which a person adds to, takes from and moves up or down, the order being the order the tool uses them in. The
   list is kept as one text, the JSON of its entries, each an id and the texts of its text columns; a secret column is
   kept for each entry as a secret of its own (<secretsAs><column>_<id>), so what was typed in it is never shown again
   and never put in the list: its field says only whether one is set. Its style is settings.css. */
import { Dropdown } from '../tool/kit/controls/dropdown.tsx';
import type { VNode } from 'preact';
import { ico } from '../symbols';
import { type EntriesRow, type EntriesActions, entriesIn, newId, secretKey, useEntries } from './entries';
import { present, nonEmpty } from '../../../platform/present';

/** Adds an entry at the end of the list: the field of its row. */
export const EntriesAdd = ({ row, on, off }: { row: EntriesRow; on: EntriesActions; off: boolean }): VNode => (
  <button
    type="button"
    class="btn st-entries-add"
    id={'st-' + row.key}
    title={nonEmpty(row.locked) ?? `Add an entry to ${row.label}`}
    disabled={off || !!row.locked}
    onClick={() => {
      on.change(row.key, JSON.stringify([...entriesIn(row.value), { id: newId() }]));
    }}
  >
    {ico('plus')} Add
  </button>
);

/** The entries of the list, a row of fields each, under the setting's row. */
export const Entries = (props: { row: EntriesRow; on: EntriesActions; off: boolean }): VNode => {
  const { row, on, entries, columns, locked, heldOf, nextOf, set, move, remove, template } = useEntries(props);

  if (!entries.length) {
    return (
      <div class="st-entries">
        <small class="st-note">None: add one.</small>
      </div>
    );
  }
  return (
    <ol class="st-entries" aria-label={row.label}>
      {entries.map((entry, at) => {
        const refused = columns
          .flatMap(column => {
            const said =
              column.kind === 'text' && entry[column.key]
                ? column.refused?.(present(entry[column.key], 'entry[column.key]'), entry)
                : undefined;
            return said ? [said] : [];
          })
          .join(' ');
        return (
          <li class="st-entry" data-entry={entry.id} style={{ gridTemplateColumns: template }}>
            <span class="st-entry-at">{at + 1}</span>
            {columns.map(column => {
              if (column.kind === 'secret') {
                const set = row.secretsSet?.includes(secretKey(row, column.key, entry.id)) ?? false;
                return (
                  <input
                    class={'in st-entry-' + column.key}
                    type="password"
                    value=""
                    placeholder={set ? `${column.label}: set, type to replace it` : `${column.label}: not set`}
                    aria-label={`${column.label} of entry ${at + 1}`}
                    title={nonEmpty(row.secretsLocked)}
                    autocomplete="new-password"
                    data-1p-ignore
                    data-lpignore="true"
                    spellcheck={false}
                    disabled={locked || !!row.secretsLocked}
                    onChange={event => {
                      const typed = event.currentTarget.value.trim();
                      event.currentTarget.value = '';
                      if (typed) {
                        on.change(secretKey(row, column.key, entry.id), typed);
                      }
                    }}
                  />
                );
              }
              const value = heldOf(entry, column);
              if (column.kind === 'choice') {
                return (
                  <Dropdown
                    class={'st-entry-' + column.key}
                    value={value}
                    aria-label={`${column.label} of entry ${at + 1}`}
                    title={column.label}
                    disabled={locked}
                    onChange={event => {
                      set(at, column.key, event.currentTarget.value);
                    }}
                  >
                    {(column.options ?? []).map(([option, label]) => (
                      <option value={option}>{label}</option>
                    ))}
                  </Dropdown>
                );
              }
              const wrong = value ? column.refused?.(value, entry) : undefined;
              return (
                <input
                  class={'in st-entry-' + column.key}
                  value={value}
                  placeholder={
                    (typeof column.placeholder === 'function' ? column.placeholder(entry) : column.placeholder) ??
                    column.label
                  }
                  aria-label={`${column.label} of entry ${at + 1}`}
                  aria-invalid={wrong ? true : undefined}
                  title={wrong ?? column.label}
                  autocomplete="off"
                  spellcheck={false}
                  disabled={locked}
                  onChange={event => {
                    set(at, column.key, event.currentTarget.value.trim());
                  }}
                />
              );
            })}
            <button
              type="button"
              class="ib"
              title="Move up"
              aria-label={`Move entry ${at + 1} up`}
              disabled={locked || nextOf(at, -1) === undefined}
              onClick={() => {
                move(at, -1);
              }}
            >
              {ico('up')}
            </button>
            <button
              type="button"
              class="ib"
              title="Move down"
              aria-label={`Move entry ${at + 1} down`}
              disabled={locked || nextOf(at, 1) === undefined}
              onClick={() => {
                move(at, 1);
              }}
            >
              {ico('down')}
            </button>
            <button
              type="button"
              class="ib"
              title="Remove"
              aria-label={`Remove entry ${at + 1}`}
              disabled={locked}
              onClick={() => {
                remove(at);
              }}
            >
              {ico('x')}
            </button>
            {refused ? <small class="st-note st-entry-refused">{refused}</small> : ''}
          </li>
        );
      })}
    </ol>
  );
};
