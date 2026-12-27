/* The Settings dialog, as IntelliJ has its Settings, the same on every page that opens it (the IDE page and the
   administration portal): the pages in a tree at the left with a field that searches every setting, and at the right
   the page that is chosen, with the level its changes are kept at. It is made of parts that are drawn here once: the
   field that searches, the tree of the pages, the level picker, the rows of the settings, and a section a page draws
   itself, such as Collaboration, which the field finds by the names of its fields. Its style is settings.css. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import { InfoTip } from './info-tip.tsx';
import { WaitingSplash } from '../tool/shared/waiting-splash.tsx';
import { Entries, EntriesAdd } from './entries.tsx';
import { CategoryTools, ToolPlaces, ToolSaid } from './structured.tsx';
import {
  type SettingRow,
  type ToolGroup,
  NOT_SET_FROM,
  type LevelChoice,
  type SettingsShown,
  type SettingsActions,
  secretSet,
  type Fold,
  type FoundAsked,
  useActionButton,
  useFetch,
  useFound,
  useLevelPicker,
  useSettingsDialog,
  useSettingRowShown,
} from './dialog';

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
  structured?: { readonly page: string; readonly categories: readonly ToolGroup[] };
  /* the page that is shown, or nothing while the field searches, and the category of it that is */
  chosen: string;
  category?: string;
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
const Found = (props: { row: SettingRow; asked: FoundAsked; on: SettingsActions; off: boolean }): VNode | null => {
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

const Control = ({ row, on, off = false }: { row: SettingRow; on: SettingsActions; off?: boolean }): VNode =>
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
      title={row.locked || undefined}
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
      title={row.locked || undefined}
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
      title={row.locked || undefined}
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
    <select
      class="in"
      id={'st-' + row.key}
      value={String(row.value)}
      aria-label={row.label}
      title={row.locked || undefined}
      disabled={off || !!row.locked}
      onChange={event => {
        on.change(row.key, event.currentTarget.value);
      }}
    >
      {(row.options ?? []).map(([value, label]) => (
        <option value={value}>{label}</option>
      ))}
    </select>
  ) : row.kind === 'text' ? (
    <input
      class="in"
      id={'st-' + row.key}
      value={String(row.value)}
      placeholder={row.placeholder}
      aria-label={row.label}
      title={row.locked || undefined}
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

export const SettingRowShown = (props: {
  row: SettingRow;
  on: SettingsActions;
  levelName: string;
  /* the names of the levels, from the least specific to the most */
  order?: readonly string[];
  fold?: Fold;
  /* opens or folds the panel under the row */
  toggle?: () => void;
  /* whether its fields are not to be changed, as the settings of a tool that is switched off */
  off?: boolean;
  /* what the field that searches holds: the panel then shows the settings it finds, or all where the row itself is found */
  sought?: string;
  /* whether why it cannot be set here is said by the warning beside its tool's name instead of under the row */
  quiet?: boolean;
  /* finds the tools with a word of a tool's row, where the row shows what it is found by */
  seek?: (word: string) => void;
}): VNode => {
  const {
    row,
    on,
    levelName,
    order,
    fold,
    toggle,
    off,
    quiet,
    beside,
    all,
    from,
    here,
    panel,
    shownInPanel,
    switchedOff,
    panelLocked,
  } = useSettingRowShown(props);

  const shownRow = (
    <div class={'st-row' + (beside ? ' st-pair' : '') + (panel.length ? ' st-has-panel' : '')} data-key={row.key}>
      <span class="st-label">
        {fold === 'open' || fold === 'folded' ? (
          <button
            type="button"
            class={'tw st-fold' + (fold === 'open' ? ' open' : '')}
            aria-expanded={fold === 'open'}
            aria-controls={'st-panel-' + row.key}
            aria-label={`${fold === 'open' ? 'Fold' : 'Open'} the settings of ${row.label}`}
            title={`${fold === 'open' ? 'Fold' : 'Open'} the settings of ${row.label}`}
            onClick={toggle}
          >
            {ico('chev')}
          </button>
        ) : (
          ''
        )}
        {row.foundBy ? <span class="st-icon">{ico(row.foundBy.icon ?? 'puzzle', row.foundBy.colour)}</span> : ''}
        <label htmlFor={'st-' + row.key} title={row.tip}>
          {row.label}
        </label>
        {row.about ? <InfoTip label={row.label} text={row.about} /> : ''}
        {row.tag ? <InfoTip label={row.label} text={row.tag.about} tag={row.tag.name} /> : ''}
        {/* why a switch cannot be changed, as a tool that others cannot run without: beside its name, before the warning
            (Peter, 2026-12-22) */}
        {row.kind === 'toggle' && row.locked ? <InfoTip label={row.label} text={row.locked} why /> : ''}
        {panelLocked.length ? <InfoTip label={row.label} text={panelLocked.join(' ')} warn /> : ''}
      </span>
      {beside ? (
        <div class="st-both" data-key={beside.key}>
          <Control row={row} on={on} off={off} />
          {/* a tool that is not used has no version to choose */}
          <Control row={beside} on={on} off={off || switchedOff} />
        </div>
      ) : (
        <Control row={row} on={on} off={off} />
      )}
      <span
        class={'st-from' + (from === 'Default' || from === NOT_SET_FROM ? '' : ' set')}
        title={all.map(one => `${one.label} set by: ${one.from}`).join('\n')}
        data-from={row.from}
        data-from-beside={beside?.from}
      >
        {from}
      </span>
      {here.length && !row.locked ? (
        <button
          type="button"
          class="ib st-reset"
          title={`Take it away from ${levelName}`}
          aria-label={`Take ${row.label} away from ${levelName}`}
          onClick={() => {
            here.forEach(one => {
              on.change(one.key, undefined);
            });
          }}
        >
          ✕
        </button>
      ) : (
        <span class="st-reset" />
      )}
      {row.foundBy ? <ToolSaid by={row.foundBy} sought={props.sought ?? ''} seek={props.seek ?? on.seek} /> : ''}
      {row.kind === 'entries' ? <Entries row={row} on={on} off={off} /> : ''}
      {row.draws ? (
        <div class="st-drawn">
          <row.draws
            value={String(row.value)}
            label={row.label}
            locked={off || !!row.locked}
            change={value => {
              on.change(row.key, value);
            }}
          />
        </div>
      ) : (
        ''
      )}
      {row.clashes.length ? <small class="st-clash">{`Also the key of ${row.clashes.join(', ')}`}</small> : ''}
      {row.locked && !quiet && row.kind !== 'toggle' ? <small class="st-note st-locked">{row.locked}</small> : ''}
      {row.found ? <Found row={row} asked={row.found} on={on} off={off} /> : ''}
      {row.note ? <small class="st-note">{row.note}</small> : ''}
      {row.below ? (
        <div class="st-below" data-key={row.below.key}>
          <Control row={row.below} on={on} off={off} />
        </div>
      ) : (
        ''
      )}
    </div>
  );
  if (!panel.length) {
    return shownRow;
  }
  return (
    <div class="st-tool" data-key={row.key}>
      {shownRow}
      <div
        class="st-panel"
        id={'st-panel-' + row.key}
        role="group"
        aria-label={`Settings of ${row.label}`}
        hidden={fold !== 'open'}
      >
        {fold === 'open'
          ? shownInPanel.map(one => (
              <SettingRowShown
                row={one}
                on={on}
                levelName={levelName}
                order={order}
                off={off || (switchedOff && !one.whileOff)}
                quiet
              />
            ))
          : ''}
      </div>
    </div>
  );
};

export const SettingsDialog = (props: { shown: SettingsShown; on: SettingsActions }): VNode => {
  const { level, seeking, rows, foldOf, toggle, sections, own, category, places, shown, on } = useSettingsDialog(props);
  const drawn = (row: SettingRow, sought: string, seek?: (word: string) => void): VNode => (
    <SettingRowShown
      key={row.key}
      row={row}
      on={on}
      levelName={level?.name ?? ''}
      order={shown.levels.map(one => one.name)}
      fold={foldOf(row)}
      toggle={() => {
        toggle(row.key);
      }}
      sought={sought}
      seek={seek}
    />
  );

  return (
    <div class="st-dialog" id="settings">
      <div class="st-side">
        <SearchField sought={shown.sought} seek={on.seek} />
        <PageTree
          pages={shown.pages}
          structured={shown.structured}
          chosen={seeking ? '' : shown.page}
          category={category?.id}
          choose={on.page}
        />
      </div>
      <div class="st-main">
        <div class="st-crumb">
          {seeking ? `Settings with "${shown.sought}"` : category ? `${shown.page} › ${category.name}` : shown.page}
          {/* what the page is about: its own, or, where it is a page of its own, the section's */}
          {seeking ? (
            ''
          ) : own ? (
            sections.map(section => (section.about ? <InfoTip label={section.page} text={section.about} /> : ''))
          ) : shown.about ? (
            <InfoTip label={shown.page} text={shown.about} />
          ) : (
            ''
          )}
        </div>
        {own ? '' : <LevelPicker levels={shown.levels} level={shown.level} choose={on.level} />}
        <div class="st-rows" hidden={own}>
          {category ? (
            <CategoryTools key={category.id} category={category} draw={drawn} />
          ) : places ? (
            <ToolPlaces rows={rows} draw={row => drawn(row, '')} />
          ) : rows.length ? (
            rows.map(row => drawn(row, shown.sought))
          ) : (
            <div class="hint">{`No setting is called "${shown.sought}".`}</div>
          )}
        </div>
        {shown.sections.map(section => (
          <div class="st-own" data-page={section.page} hidden={!sections.includes(section)}>
            {seeking ? (
              <h3 class="st-own-head">
                {section.page}
                {section.about ? <InfoTip label={section.page} text={section.about} /> : ''}
              </h3>
            ) : (
              ''
            )}
            {section.content}
          </div>
        ))}
      </div>
    </div>
  );
};
