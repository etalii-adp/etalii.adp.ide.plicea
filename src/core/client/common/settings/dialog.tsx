/* The Settings dialog, as IntelliJ has its Settings, the same on every page that opens it (the IDE page and the
   administration portal): the pages in a tree at the left with a field that searches every setting, and at the right
   the page that is chosen, with the level its changes are kept at. It is made of parts that are drawn here once: the
   field that searches, the tree of the pages, the level picker, the rows of the settings, and a section a page draws
   itself, such as Collaboration, which the field finds by the names of its fields. Its style is settings.css. */
import type { ComponentChild, VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../symbols';
import { InfoTip } from './info-tip.tsx';
import { found } from './search';
import { Entries, EntriesAdd } from './entries.tsx';
import type { EntryColumn } from '../tool/types';

/* a setting as a row of a page: what holds of it, the level that says so, what the level changes are kept at sets of
   it, and the other commands that have the same key, for a key */
export interface SettingRow {
  key: string;
  label: string;
  /* what the setting is for, said in a tooltip beside its name */
  about?: string;
  kind: 'choice' | 'toggle' | 'key' | 'text' | 'secret' | 'lines' | 'prose' | 'entries';
  options?: readonly (readonly [string, string])[];
  /* what a text field shows where it is left empty */
  placeholder?: string;
  /* of a list of entries (entries.tsx): the columns of each entry, what a secret of an entry is kept by before its
     column and id, and the secrets of its entries that you or the host instance hold */
  columns?: readonly EntryColumn[];
  secretsAs?: string;
  secretsSet?: readonly string[];
  /* why the secrets of its entries cannot be kept here, where they cannot */
  secretsLocked?: string;
  value: string | boolean;
  from: string;
  /* whether the level that is chosen sets it, so that it can be taken away there */
  setHere: boolean;
  clashes: readonly string[];
  /* the key of the setting whose row it is drawn on, where it has no row of its own */
  besideOf?: string;
  /* the setting drawn on this row beside its own field, as a tool's version beside whether it is used */
  beside?: SettingRow;
  /* the key of the row it is drawn under, in that row's panel, where it has no row of its own on the page */
  under?: string;
  /* the settings drawn under this row, folded until the row is opened: a tool's settings panel under its row of
     Tools */
  panel?: readonly SettingRow[];
  /* shown only while the row of this key holds one of these values */
  shownWhen?: { readonly key: string; readonly is: readonly string[] };
  /* why the level that is chosen cannot set it, where it cannot: its field is then not to be changed */
  locked?: string;
  /* what the row says below its field, as that it is not used while another connection is chosen: a state, not a
     description, so it stays in sight */
  note?: string;
  /* what a tooltip on the row's name says, as the tools a tool depends on, one to a line */
  tip?: string;
}
/* what the row says where nothing sets it, and where only the default does */
export const NOT_SET_FROM = 'Not set';
/* a level the changes can be kept at: its name, where it is kept, and why it cannot be written here, where it cannot */
export interface LevelChoice {
  id: string;
  name: string;
  where: string;
  locked: string;
}
/* A page that draws its fields itself and keeps them in its own way, not at a level: what the field that searches
   finds it by (the names of its fields), what it says above its fields, where it is kept included, and the fields.
   Its name is said once: by the heading of the dialog on its page, and by a heading of its own while the field searches. Its fields stay in the
   dialog while another page is shown, so that OK reads them wherever the dialog is. */
export interface SettingsSection {
  page: string;
  words: readonly string[];
  /* what the page is about, said in a tooltip beside its name */
  about: string;
  content: ComponentChild;
}
export interface SettingsShown {
  pages: readonly string[];
  page: string;
  /* what the page is about, said in a tooltip beside its name */
  about: string;
  sought: string;
  levels: readonly LevelChoice[];
  level: string;
  rows: readonly (SettingRow & { page: string })[];
  sections: readonly SettingsSection[];
}
export interface SettingsActions {
  page: (page: string) => void;
  seek: (text: string) => void;
  level: (level: string) => void;
  /* changes a setting at the level that is chosen; undefined takes it away there */
  change: (key: string, value: string | boolean | undefined) => void;
  /* a key that was pressed in the field of a command's key, as the Keymap writes it */
  record: (event: KeyboardEvent) => string;
}

/* Puts each row that goes under another in that row's panel, in the order the rows come in; a row whose row is not
   shown stays a row of its own. */
export function withPanels<Row extends SettingRow>(rows: readonly Row[]): Row[] {
  const keys = new Set(rows.map(row => row.key));
  const goesUnder = (row: Row): boolean => !!row.under && row.under !== row.key && keys.has(row.under);
  const values = new Map(rows.map(row => [row.key, String(row.value)] as const));
  /* a row shown only while another holds one of some values is left out while it does not */
  const hidden = (row: Row): boolean =>
    !!row.shownWhen && !row.shownWhen.is.includes(values.get(row.shownWhen.key) ?? '');
  return rows
    .filter(row => !goesUnder(row) && !hidden(row))
    .map(row => {
      const panel = rows.filter(one => goesUnder(one) && one.under === row.key && !hidden(one));
      return panel.length ? { ...row, panel } : row;
    });
}
/* whether a row is found by what is typed in the field that searches: by its own words, or by those of a setting in its
   panel */
const rowFound = (sought: string, row: SettingRow & { page?: string }): boolean =>
  found(sought, [
    row.label,
    ...(row.page ? [row.page] : []),
    ...(row.about ? [row.about] : []),
    ...(row.beside ? [row.beside.label] : []),
  ]);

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
    onInput={event => seek(event.currentTarget.value)}
  />
);

export const PageTree = ({
  pages,
  chosen,
  choose,
}: {
  pages: readonly string[];
  /* the page that is shown, or nothing while the field searches */
  chosen: string;
  choose: (page: string) => void;
}): VNode => (
  <div class="st-tree" role="tree" aria-label="Pages">
    {pages.map(page => (
      <button
        type="button"
        role="treeitem"
        class={'st-page' + (page === chosen ? ' on' : '')}
        aria-selected={page === chosen}
        data-page={page}
        onClick={() => choose(page)}
      >
        {page}
      </button>
    ))}
  </div>
);

export const LevelPicker = ({
  levels,
  level,
  choose,
}: {
  levels: readonly LevelChoice[];
  level: string;
  choose: (level: string) => void;
}): VNode => {
  const chosen = levels.find(one => one.id === level);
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
            onClick={() => choose(one.id)}
          >
            {one.name}
          </button>
        ))}
      </div>
      {chosen ? <InfoTip label="where changes are kept" text={`Kept in ${chosen.where}.`} /> : ''}
    </div>
  );
};

/* whether a secret is held: what holds of it is true where a level holds it, and what was typed where it waits for OK */
const secretSet = (row: SettingRow): boolean => row.value === true || (typeof row.value === 'string' && !!row.value);

const Control = ({ row, on, off = false }: { row: SettingRow; on: SettingsActions; off?: boolean }): VNode =>
  row.kind === 'entries' ? (
    <EntriesAdd row={row} on={on} off={off} />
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
        if (typed) on.change(row.key, typed);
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
      onChange={event =>
        on.change(
          row.key,
          event.currentTarget.value
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean)
            .join('\n'),
        )
      }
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
      onChange={event => on.change(row.key, event.currentTarget.value.replace(/\r\n?/g, '\n').trim())}
    />
  ) : row.kind === 'toggle' ? (
    <input
      type="checkbox"
      id={'st-' + row.key}
      checked={row.value === true}
      title={row.locked || undefined}
      disabled={off || !!row.locked}
      onChange={event => on.change(row.key, event.currentTarget.checked)}
    />
  ) : row.kind === 'choice' ? (
    <select
      class="in"
      id={'st-' + row.key}
      value={String(row.value)}
      aria-label={row.label}
      title={row.locked || undefined}
      disabled={off || !!row.locked}
      onChange={event => on.change(row.key, event.currentTarget.value)}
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
      onChange={event => on.change(row.key, event.currentTarget.value.trim())}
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
        if (event.key === 'Tab' && !event.ctrlKey && !event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        const key = on.record(event);
        if (key) on.change(row.key, key);
      }}
    />
  );

/* how a row shows the panel under it: open, folded, or none, with room kept for the button that opens one where other
   rows of the page have a panel, so that their names line up */
export type Fold = 'open' | 'folded' | 'none';

export const SettingRowShown = ({
  row,
  on,
  levelName,
  order = [],
  fold = 'none',
  toggle,
  off = false,
  sought = '',
  quiet = false,
}: {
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
}): VNode => {
  const beside = row.beside;
  /* the settings of the row, and the level that says each; the row says the more specific of the levels where they
     differ, and its title says both */
  const all = beside ? [row, beside] : [row];
  const from = all.map(one => one.from).reduce((most, one) => (order.indexOf(one) > order.indexOf(most) ? one : most));
  const here = all.filter(one => one.setHere);
  const panel = row.panel ?? [];
  const shownInPanel = sought && !rowFound(sought, row) ? panel.filter(one => rowFound(sought, one)) : panel;
  /* a tool that is switched off has neither a version nor settings to choose */
  const switchedOff = row.kind === 'toggle' && row.value !== true;
  /* why settings of the panel cannot be set at the level chosen: said once, as a warning beside the tool's name, and
     not under each of them */
  const panelLocked = [...new Set(panel.map(one => one.locked).filter((one): one is string => !!one))];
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
        <label for={'st-' + row.key} title={row.tip}>
          {row.label}
        </label>
        {row.about ? <InfoTip label={row.label} text={row.about} /> : ''}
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
          onClick={() => here.forEach(one => on.change(one.key, undefined))}
        >
          ✕
        </button>
      ) : (
        <span class="st-reset" />
      )}
      {row.kind === 'entries' ? <Entries row={row} on={on} off={off} /> : ''}
      {row.clashes.length ? <small class="st-clash">{`Also the key of ${row.clashes.join(', ')}`}</small> : ''}
      {row.locked && !quiet ? <small class="st-note st-locked">{row.locked}</small> : ''}
      {row.note ? <small class="st-note">{row.note}</small> : ''}
    </div>
  );
  if (!panel.length) return shownRow;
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
              <SettingRowShown row={one} on={on} levelName={levelName} order={order} off={off || switchedOff} quiet />
            ))
          : ''}
      </div>
    </div>
  );
};

export const SettingsDialog = ({ shown, on }: { shown: SettingsShown; on: SettingsActions }): VNode => {
  const level = shown.levels.find(one => one.id === shown.level);
  const seeking = !!shown.sought;
  /* the rows whose panel is open: none until one is opened; while the field searches, every panel with a setting it
     finds */
  const [opened, open] = useState<ReadonlySet<string>>(new Set());
  const rows = seeking
    ? shown.rows.filter(
        row => rowFound(shown.sought, row) || (row.panel ?? []).some(one => rowFound(shown.sought, one)),
      )
    : shown.rows.filter(row => row.page === shown.page);
  /* a row with no panel has no button before its name, so its name starts where the button of a row with one does */
  const foldOf = (row: SettingRow): Fold =>
    !row.panel?.length
      ? 'none'
      : opened.has(row.key) || (seeking && row.panel.some(one => rowFound(shown.sought, one)))
        ? 'open'
        : 'folded';
  const toggle = (key: string): void =>
    open(now => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  /* the pages of their own that are shown: the one that is chosen, or, while the field searches, each it finds */
  const sections = shown.sections.filter(section =>
    seeking ? found(shown.sought, [section.page, ...section.words]) : section.page === shown.page,
  );
  /* where only pages of their own are shown, no level is chosen: each keeps its fields in its own way */
  const own = sections.length > 0 && !rows.length;
  return (
    <div class="st-dialog" id="settings">
      <div class="st-side">
        <SearchField sought={shown.sought} seek={on.seek} />
        <PageTree pages={shown.pages} chosen={seeking ? '' : shown.page} choose={on.page} />
      </div>
      <div class="st-main">
        <div class="st-crumb">
          {seeking ? `Settings with "${shown.sought}"` : shown.page}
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
          {rows.length ? (
            rows.map(row => (
              <SettingRowShown
                row={row}
                on={on}
                levelName={level?.name ?? ''}
                order={shown.levels.map(one => one.name)}
                fold={foldOf(row)}
                toggle={() => toggle(row.key)}
                sought={shown.sought}
              />
            ))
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
