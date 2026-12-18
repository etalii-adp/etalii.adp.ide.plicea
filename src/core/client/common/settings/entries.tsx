/* A setting that is a list of entries (ToolSetting.columns), as the endpoints of OSM Overpass: a row of fields for each
   entry, which a person adds to, takes from and moves up or down, the order being the order the tool uses them in. The
   list is kept as one text, the JSON of its entries, each an id and the texts of its text columns; a secret column is
   kept for each entry as a secret of its own (<secretsAs><column>_<id>), so what was typed in it is never shown again
   and never put in the list: its field says only whether one is set. Its style is settings.css. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import { type EntriesRow, type EntriesActions, type Entry, entriesIn, newId, secretKey } from './entries';

/** Adds an entry at the end of the list: the field of its row. */
export const EntriesAdd = ({ row, on, off }: { row: EntriesRow; on: EntriesActions; off: boolean }): VNode => (
  <button
    type="button"
    class="btn st-entries-add"
    id={'st-' + row.key}
    title={row.locked || `Add an entry to ${row.label}`}
    disabled={off || !!row.locked}
    onClick={() => on.change(row.key, JSON.stringify([...entriesIn(row.value), { id: newId() }]))}
  >
    {ico('plus')} Add
  </button>
);

/** The entries of the list, a row of fields each, under the setting's row. */
export const Entries = ({ row, on, off }: { row: EntriesRow; on: EntriesActions; off: boolean }): VNode => {
  const entries = entriesIn(row.value);
  const columns = row.columns ?? [];
  const locked = off || !!row.locked;
  const keep = (next: readonly Entry[]) => on.change(row.key, JSON.stringify(next));
  const move = (at: number, by: number) => {
    const next = [...entries];
    const [one] = next.splice(at, 1);
    next.splice(at + by, 0, one!);
    keep(next);
  };
  const remove = (at: number) => {
    const gone = entries[at]!;
    for (const column of columns)
      if (column.kind === 'secret' && row.secretsSet?.includes(secretKey(row, column.key, gone.id)))
        on.change(secretKey(row, column.key, gone.id), undefined);
    keep(entries.filter((_, index) => index !== at));
  };
  /* the number, a field for each column, the first one the widest, and the three buttons */
  const template = `18px ${columns.map((_, at) => (at === 0 ? 'minmax(0, 4fr)' : 'minmax(0, 1.6fr)')).join(' ')} 22px 22px 22px`;
  if (!entries.length)
    return (
      <div class="st-entries">
        <small class="st-note">None: add one.</small>
      </div>
    );
  return (
    <ol class="st-entries" aria-label={row.label}>
      {entries.map((entry, at) => {
        const refused = columns
          .flatMap(column => {
            const said = column.kind === 'text' && entry[column.key] ? column.refused?.(entry[column.key]!) : undefined;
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
                    title={row.secretsLocked || undefined}
                    autocomplete="new-password"
                    data-1p-ignore
                    data-lpignore="true"
                    spellcheck={false}
                    disabled={locked || !!row.secretsLocked}
                    onChange={event => {
                      const typed = event.currentTarget.value.trim();
                      event.currentTarget.value = '';
                      if (typed) on.change(secretKey(row, column.key, entry.id), typed);
                    }}
                  />
                );
              }
              const value = entry[column.key] ?? '';
              const wrong = value ? column.refused?.(value) : undefined;
              return (
                <input
                  class={'in st-entry-' + column.key}
                  value={value}
                  placeholder={column.placeholder ?? column.label}
                  aria-label={`${column.label} of entry ${at + 1}`}
                  aria-invalid={wrong ? true : undefined}
                  title={wrong ?? column.label}
                  autocomplete="off"
                  spellcheck={false}
                  disabled={locked}
                  onChange={event =>
                    keep(
                      entries.map((one, index) =>
                        index === at ? { ...one, [column.key]: event.currentTarget.value.trim() } : one,
                      ),
                    )
                  }
                />
              );
            })}
            <button
              type="button"
              class="ib"
              title="Move up"
              aria-label={`Move entry ${at + 1} up`}
              disabled={locked || at === 0}
              onClick={() => move(at, -1)}
            >
              {ico('up')}
            </button>
            <button
              type="button"
              class="ib"
              title="Move down"
              aria-label={`Move entry ${at + 1} down`}
              disabled={locked || at === entries.length - 1}
              onClick={() => move(at, 1)}
            >
              {ico('down')}
            </button>
            <button
              type="button"
              class="ib"
              title="Remove"
              aria-label={`Remove entry ${at + 1}`}
              disabled={locked}
              onClick={() => remove(at)}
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
