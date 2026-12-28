/* The Settings dialog, as IntelliJ has its Settings, the same on every page that opens it (the IDE page and the
   administration portal): the pages in a tree at the left with a field that searches every setting, and at the right
   the page that is chosen, with the level its changes are kept at. It is made of parts that are drawn here once: the
   field that searches, the tree of the pages, the level picker, the rows of the settings, and a section a page draws
   itself, such as Collaboration, which the field finds by the names of its fields. Its style is settings.css. */
import { Dropdown } from '../tool/kit/controls/dropdown.tsx';
import type { VNode } from 'preact';
import {
  type FoundAsked,
  type LevelChoice,
  type SettingRow,
  type SettingsActions,
  type ToolGroup,
  useActionButton,
  useFetch,
  useFound,
} from './use-fetch';
import { secretSet, useLevelPicker } from './dialog';
import { InfoTip } from './info-tip.tsx';
import { WaitingSplash } from '../tool/kit/pictures/waiting-splash.tsx';
import { EntriesAdd } from './entries.tsx';
import { nonEmpty } from '../../../platform/present';

export const SearchField = ({ sought, seek }: { sought: string; seek: (text: string) => void }): VNode => (
  <input
    class="in"
    id="st-q"
    type="search"
    name="settings-search"
    autocomplete="off"
    data-1p-ignore
    data-lpignore="true"
    placeholder="Search settings"
    aria-label="Search settings"
    value={sought}
    onInput={event => {
      seek(event.currentTarget.value);
    }}
  />
);

export const PageTree = ({
  pages,
  structured,
  chosen,
  category,
  choose,
}: {
  pages: readonly string[];
  /* the page that has a page for each category below it, always in sight, and those categories */
  structured?: { readonly page: string; readonly categories: readonly ToolGroup[] } | undefined;
  /* the page that is shown, or nothing while the field searches, and the category of it that is */
  chosen: string;
  category?: string | undefined;
  choose: (page: string, category?: string) => void;
}): VNode => (
  <div class="st-tree" role="tree" aria-label="Pages">
    {pages.map(page => {
      const below = page === structured?.page ? structured.categories : [];
      const on = page === chosen && !category;
      return (
        <>
          <button
            type="button"
            role="treeitem"
            class={'st-page' + (on ? ' on' : '')}
            aria-level={1}
            aria-selected={on}
            aria-expanded={below.length ? true : undefined}
            data-page={page}
            onClick={() => {
              choose(page);
            }}
          >
            {page}
          </button>
          {below.map(({ id, name }) => {
            const shown = page === chosen && id === category;
            return (
              <button
                type="button"
                role="treeitem"
                class={'st-page st-subpage' + (shown ? ' on' : '')}
                aria-level={2}
                aria-selected={shown}
                data-category={id}
                onClick={() => {
                  choose(page, id);
                }}
              >
                {name}
              </button>
            );
          })}
        </>
      );
    })}
  </div>
);

export const LevelPicker = (props: {
  levels: readonly LevelChoice[];
  level: string;
  choose: (level: string) => void;
}): VNode => {
  const { chosen, levels, level, choose } = useLevelPicker(props);

  return (
    <div class="st-levels">
      <span>Store changes in</span>
      <div class="st-seg" role="radiogroup" aria-label="Store changes in">
        {levels.map(one => (
          <button
            type="button"
            role="radio"
            class={one.id === level ? 'on' : ''}
            aria-checked={one.id === level}
            data-level={one.id}
            disabled={!!one.locked}
            title={one.locked || `Kept in ${one.where}`}
            onClick={() => {
              choose(one.id);
            }}
          >
            {one.name}
          </button>
        ))}
      </div>
      {chosen ? <InfoTip label="where changes are kept" text={`Kept in ${chosen.where}.`} /> : ''}
    </div>
  );
};

/* a button that does something now and keeps no value: it is named by what it does (the row's placeholder), and shows
   the waiting splash over the window while that runs (Peter, 2026-12-21) */
const ActionButton = ({ row, on, off }: { row: SettingRow; on: SettingsActions; off: boolean }): VNode => {
  const { busy, press } = useActionButton({ row, on });

  return (
    <button
      type="button"
      class={'btn' + (busy ? ' st-busy' : '')}
      id={'st-' + row.key}
      disabled={off || busy}
      aria-busy={busy}
      onClick={press}
    >
      {busy ? <WaitingSplash label={`${row.placeholder ?? row.label}: working`} /> : ''}
      {row.placeholder ?? row.label}
    </button>
  );
};

/* what a setting comes to where the program runs, as the program it leads to and its version, below its field */
export const Found = (props: {
  row: SettingRow;
  asked: FoundAsked;
  on: SettingsActions;
  off: boolean;
}): VNode | null => {
  const answer = useFound(props);
  const fetch = useFetch(props);

  return answer?.said ? (
    <small class={'st-note st-found' + (answer.ok ? '' : ' st-wrong')} role="status">
      {fetch.failed || answer.said}
      {/* what the tool offers to do about it, as IntelliJ offers to download and install Git */}
      {answer.fetches ? (
        <button
          type="button"
          class={'btn st-fetch' + (fetch.busy ? ' st-busy' : '')}
          disabled={props.off || fetch.busy}
          aria-busy={fetch.busy}
          onClick={fetch.press}
        >
          {fetch.busy ? <WaitingSplash label={`${answer.fetches}: working`} /> : ''}
          {fetch.busy && fetch.percent !== null ? `${answer.fetches}: ${fetch.percent}%` : answer.fetches}
        </button>
      ) : (
        ''
      )}
      {/* a download that runs can be ended */}
      {answer.fetches && fetch.busy && fetch.cancels ? (
        <button type="button" class="btn st-fetch st-cancel" onClick={fetch.cancel}>
          Cancel
        </button>
      ) : (
        ''
      )}
      {/* a program the tool downloaded for Plicea can be taken away again */}
      {answer.removes && fetch.removes ? (
        <button
          type="button"
          class="btn st-fetch st-remove"
          disabled={props.off || fetch.busy}
          title="Deletes the program that was downloaded for Plicea, and clears this setting"
          onClick={fetch.remove}
        >
          Remove
        </button>
      ) : (
        ''
      )}
    </small>
  ) : null;
};

export const Control = ({ row, on, off = false }: { row: SettingRow; on: SettingsActions; off?: boolean }): VNode =>
  row.kind === 'entries' ? (
    <EntriesAdd row={row} on={on} off={off} />
  ) : row.kind === 'drawn' ? (
    /* what its tool draws of it is below its row, as wide as that */
    <span />
  ) : row.kind === 'button' ? (
    <ActionButton row={row} on={on} off={off} />
  ) : row.kind === 'secret' ? (
    /* what a secret is is never shown, and never filled in again: a new one replaces it, and ✕ takes it away */
    <input
      class="in"
      id={'st-' + row.key}
      type="password"
      value=""
      placeholder={secretSet(row) ? 'Set: type to replace it' : 'Not set'}
      aria-label={row.label}
      title={nonEmpty(row.locked)}
      autocomplete="new-password"
      data-1p-ignore
      data-lpignore="true"
      spellcheck={false}
      disabled={off || !!row.locked}
      onChange={event => {
        const typed = event.currentTarget.value.trim();
        event.currentTarget.value = '';
        if (typed) {
          on.change(row.key, typed);
        }
      }}
    />
  ) : row.kind === 'lines' ? (
    <textarea
      class="in mono st-lines"
      id={'st-' + row.key}
      value={String(row.value)}
      rows={3}
      aria-label={row.label}
      title={nonEmpty(row.locked)}
      spellcheck={false}
      disabled={off || !!row.locked}
      onChange={event => {
        on.change(
          row.key,
          event.currentTarget.value
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean)
            .join('\n'),
        );
      }}
    />
  ) : row.kind === 'prose' ? (
    <textarea
      class="in st-lines st-prose"
      id={'st-' + row.key}
      value={String(row.value)}
      rows={6}
      placeholder={row.placeholder}
      aria-label={row.label}
      title={nonEmpty(row.locked)}
      disabled={off || !!row.locked}
      onChange={event => {
        on.change(row.key, event.currentTarget.value.replace(/\r\n?/g, '\n').trim());
      }}
    />
  ) : row.kind === 'toggle' ? (
    <input
      type="checkbox"
      id={'st-' + row.key}
      checked={row.value === true}
      disabled={off || !!row.locked}
      onChange={event => {
        on.change(row.key, event.currentTarget.checked);
      }}
    />
  ) : row.kind === 'choice' ? (
    <Dropdown
      id={'st-' + row.key}
      value={String(row.value)}
      aria-label={row.label}
      title={nonEmpty(row.locked)}
      disabled={off || !!row.locked}
      onChange={event => {
        on.change(row.key, event.currentTarget.value);
      }}
    >
      {(row.options ?? []).map(([value, label]) => (
        <option value={value}>{label}</option>
      ))}
    </Dropdown>
  ) : row.kind === 'text' ? (
    <input
      class="in"
      id={'st-' + row.key}
      value={String(row.value)}
      placeholder={row.placeholder}
      aria-label={row.label}
      title={nonEmpty(row.locked)}
      disabled={off || !!row.locked}
      autocomplete="off"
      spellcheck={false}
      onChange={event => {
        on.change(row.key, event.currentTarget.value.trim());
      }}
    />
  ) : (
    <input
      class="in mono st-key"
      id={'st-' + row.key}
      value={String(row.value)}
      readOnly
      placeholder="None"
      title="Press the keys for this command here"
      aria-label={`Key of ${row.label}`}
      onKeyDown={event => {
        if (event.key === 'Tab' && !event.ctrlKey && !event.altKey) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const key = on.record(event);
        if (key) {
          on.change(row.key, key);
        }
      }}
    />
  );
