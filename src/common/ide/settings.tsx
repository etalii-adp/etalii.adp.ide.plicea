/* The templates of the Settings dialog: its "Collaboration" section (spec 102, FR-044, research R11), the signalling
   relays, the STUN servers and a TURN server a collaboration connects through. An empty field leaves the default in
   place, which it shows. */
import type { VNode } from 'preact';

export interface CollaborationShown {
  relays: string;
  stun: string;
  turnUrl: string;
  turnName: string;
  turnSecret: string;
  /* what each field is where it is left empty */
  defaults: { relays: string; stun: string; turn: string };
}

export const CollaborationSettings = (shown: CollaborationShown): VNode => (
  <div class="set-section" id="set-collaborate">
    <h3>Collaboration</h3>
    <p class="set-about">
      How the pages of a shared drawing find each other. Leave a field empty for the default it shows.
    </p>
    <label for="set-relays">Signalling relays, one per line</label>
    <textarea class="in mono" id="set-relays" rows={3} placeholder={shown.defaults.relays} spellcheck={false}>
      {shown.relays}
    </textarea>
    <label for="set-stun">STUN servers, one per line</label>
    <textarea class="in mono" id="set-stun" rows={2} placeholder={shown.defaults.stun} spellcheck={false}>
      {shown.stun}
    </textarea>
    <label for="set-turn">TURN server, for networks that allow no direct connection</label>
    <input
      class="in mono"
      id="set-turn"
      value={shown.turnUrl}
      placeholder={shown.defaults.turn}
      autocomplete="off"
      spellcheck={false}
    />
    <div class="set-pair">
      <input
        class="in"
        id="set-turn-name"
        value={shown.turnName}
        placeholder="Name"
        aria-label="Name at the TURN server"
        autocomplete="off"
        data-1p-ignore
        data-lpignore="true"
      />
      <input
        class="in"
        id="set-turn-secret"
        type="password"
        value={shown.turnSecret}
        placeholder="Credential"
        aria-label="Credential at the TURN server"
        autocomplete="new-password"
        data-1p-ignore
        data-lpignore="true"
      />
    </div>
  </div>
);

/* ---- the dialog as a whole, as IntelliJ has its Settings: the pages in a tree at the left with a field that searches
   every setting, and at the right the page that is chosen, with the level its changes are kept at ---- */

/* a setting as a row of a page: what holds of it, the level that says so, what the level changes are kept at sets of
   it, and the other commands that have the same key, for a key */
export interface SettingRow {
  key: string;
  label: string;
  kind: 'choice' | 'toggle' | 'key';
  options?: readonly (readonly [string, string])[];
  value: string | boolean;
  from: string;
  /* whether the level that is chosen sets it, so that it can be taken away there */
  setHere: boolean;
  clashes: readonly string[];
}
/* a level the changes can be kept at: its name, where it is kept, and why it cannot be written here, where it cannot */
export interface LevelChoice {
  id: string;
  name: string;
  where: string;
  locked: string;
}
export interface SettingsShown {
  pages: readonly string[];
  page: string;
  /* what the page says above its settings */
  about: string;
  sought: string;
  levels: readonly LevelChoice[];
  level: string;
  rows: readonly (SettingRow & { page: string })[];
  collaboration: CollaborationShown;
  collaborationPage: string;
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

const Control = ({ row, on }: { row: SettingRow; on: SettingsActions }): VNode =>
  row.kind === 'toggle' ? (
    <input
      type="checkbox"
      id={'st-' + row.key}
      checked={row.value === true}
      onChange={event => on.change(row.key, event.currentTarget.checked)}
    />
  ) : row.kind === 'choice' ? (
    <select
      class="in"
      id={'st-' + row.key}
      value={String(row.value)}
      onChange={event => on.change(row.key, event.currentTarget.value)}
    >
      {(row.options ?? []).map(([value, label]) => (
        <option value={value}>{label}</option>
      ))}
    </select>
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

const Row = ({ row, on, levelName }: { row: SettingRow; on: SettingsActions; levelName: string }): VNode => (
  <div class="st-row" data-key={row.key}>
    <label for={'st-' + row.key}>{row.label}</label>
    <Control row={row} on={on} />
    <span class={'st-from' + (row.from === 'Default' ? '' : ' set')} title={`Set by: ${row.from}`}>
      {row.from}
    </span>
    {row.setHere ? (
      <button
        type="button"
        class="ib st-reset"
        title={`Take it away from ${levelName}`}
        aria-label={`Take ${row.label} away from ${levelName}`}
        onClick={() => on.change(row.key, undefined)}
      >
        ✕
      </button>
    ) : (
      <span class="st-reset" />
    )}
    {row.clashes.length ? <small class="st-clash">{`Also the key of ${row.clashes.join(', ')}`}</small> : ''}
  </div>
);

export const SettingsDialog = ({ shown, on }: { shown: SettingsShown; on: SettingsActions }): VNode => {
  const level = shown.levels.find(one => one.id === shown.level);
  const rows = shown.sought
    ? shown.rows.filter(row => row.label.toLowerCase().includes(shown.sought.toLowerCase()))
    : shown.rows.filter(row => row.page === shown.page);
  const collaborating = !shown.sought && shown.page === shown.collaborationPage;
  return (
    <div class="st" id="settings">
      <div class="st-side">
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
          value={shown.sought}
          onInput={event => on.seek(event.currentTarget.value)}
        />
        <div class="st-tree" role="tree" aria-label="Pages">
          {shown.pages.map(page => (
            <button
              type="button"
              role="treeitem"
              class={'st-page' + (!shown.sought && page === shown.page ? ' on' : '')}
              aria-selected={!shown.sought && page === shown.page}
              data-page={page}
              onClick={() => on.page(page)}
            >
              {page}
            </button>
          ))}
        </div>
      </div>
      <div class="st-main">
        <div class="st-crumb">{shown.sought ? `Settings with "${shown.sought}"` : shown.page}</div>
        {collaborating ? (
          <p class="set-about">Kept as your own settings, in this browser and in your account.</p>
        ) : (
          <div class="st-levels">
            <span>Store changes in</span>
            <div class="st-seg" role="radiogroup" aria-label="Store changes in">
              {shown.levels.map(one => (
                <button
                  type="button"
                  role="radio"
                  class={one.id === shown.level ? 'on' : ''}
                  aria-checked={one.id === shown.level}
                  data-level={one.id}
                  disabled={!!one.locked}
                  title={one.locked || `Kept in ${one.where}`}
                  onClick={() => on.level(one.id)}
                >
                  {one.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {collaborating || !level ? '' : <p class="st-where">{`Kept in ${level.where}.`}</p>}
        {shown.about && !collaborating ? <p class="set-about st-about">{shown.about}</p> : ''}
        <div class="st-rows" hidden={collaborating}>
          {rows.length ? (
            rows.map(row => <Row row={row} on={on} levelName={level?.name ?? ''} />)
          ) : (
            <div class="hint">{`No setting is called "${shown.sought}".`}</div>
          )}
        </div>
        <div hidden={!collaborating}>
          <CollaborationSettings {...shown.collaboration} />
        </div>
      </div>
    </div>
  );
};
