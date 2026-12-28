/* What the settings look like: a row, and the dialog. */
import { NOT_SET_FROM, type SettingRow, type SettingsActions, type SettingsShown } from './use-fetch';
import { type Fold, useSettingRowShown, useSettingsDialog } from './dialog';
import type { VNode } from 'preact';
import { ico } from '../symbols';
import { InfoTip } from './info-tip.tsx';
import { Control, Found, LevelPicker, PageTree, SearchField } from './dialog.tsx';
import { CategoryTools, ToolPlaces, ToolSaid } from './structured.tsx';
import { Entries } from './entries.tsx';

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
  seek?: ((word: string) => void) | undefined;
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
