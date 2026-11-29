/* What the Properties tool window looks like: a head that says what the sheet is of, and groups of rows, each a label
   with a text or a control. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import { KINDS } from './kinds';
import { modeOf, showAll } from './model';
import type { Item, PropControl, PropGroup, PropSheet, ViewMode } from './types';

/* what the controls of a sheet ask for; the name and the icon get their element, for what was typed and for where the
   icon picker goes */
export interface PropActions {
  rename: (field: HTMLInputElement) => void;
  icon: (button: HTMLElement) => void;
  mode: (mode: ViewMode) => void;
  all: (on: boolean) => void;
  ref: (ref: string) => void;
}

/* a control in place of a text, for the rows of an item that can be changed */
const Control = ({ control, item, on }: { control: PropControl; item: Item; on: PropActions }): VNode => {
  if ('name' in control)
    return (
      <span>
        <input
          class="in"
          id="p-name"
          value={item.name}
          aria-label="Name"
          disabled={control.lock}
          onChange={event => on.rename(event.currentTarget)}
        />
      </span>
    );
  if ('icon' in control)
    return (
      <span>
        <button
          class="tbtn"
          id="p-icon"
          style="height:22px;margin-left:-8px"
          disabled={control.lock}
          onClick={event => on.icon(event.currentTarget)}
        >
          {ico(item.icon || KINDS[item.kind].icon, 'c-' + KINDS[item.kind].colour)}
          {item.icon ? 'Custom' : 'Default'}
        </button>
      </span>
    );
  if ('mode' in control)
    return (
      <span>
        <select
          class="in"
          id="p-mode"
          aria-label="View as"
          value={modeOf(item)}
          onChange={event => on.mode(event.currentTarget.value as ViewMode)}
        >
          <option value="logical">Logical Structure</option>
          <option value="files">File System</option>
        </select>
      </span>
    );
  if ('all' in control)
    return (
      <span>
        <input
          type="checkbox"
          id="p-all"
          aria-label="Show all files"
          checked={showAll(item)}
          disabled={modeOf(item) !== 'files'}
          onChange={event => on.all(event.currentTarget.checked)}
        />
      </span>
    );
  return (
    <span>
      <select
        class="in mono"
        id="p-ref"
        aria-label="Branch or tag"
        value={item.link?.ref}
        onChange={event => on.ref(event.currentTarget.value)}
      >
        {(item.link?.refs ?? []).map(ref => (
          <option>{ref}</option>
        ))}
      </select>
    </span>
  );
};

/* a text; an id wraps, and a path or a commit hash is set in the monospaced font */
const Text = ({ text, red }: { text: string; red?: boolean | number }): VNode => (
  <span>
    <span
      class={
        'v' +
        (red ? ' red' : '') +
        (/^[0-9a-z]{25}$/.test(text) ? ' mono wrap' : /[\/@]|^[a-f0-9]{7}$/.test(text) ? ' mono' : '')
      }
      title={text}
    >
      {text}
    </span>
  </span>
);

/* item is the selected item, which the controls of a sheet are about */
export const Properties = ({ sheet, item, on }: { sheet: PropSheet; item: Item; on: PropActions }): VNode => (
  <>
    <div class="pg-head">
      {ico(sheet.icon, 'c-' + (sheet.colour || 'muted'))}
      <b>{sheet.title}</b>
      <small>{sheet.subtitle}</small>
    </div>
    <div class="pgrid">
      {sheet.groups
        .filter((group): group is PropGroup => !!group)
        .map(([title, rows]) => (
          <>
            <div class="pc">{title}</div>
            {rows.map(([label, value, red]) => (
              <div class="pr">
                <span>
                  <span class="v">{label}</span>
                </span>
                {typeof value === 'string' ? (
                  <Text text={value} red={red} />
                ) : (
                  <Control control={value} item={item} on={on} />
                )}
              </div>
            ))}
          </>
        ))}
    </div>
  </>
);
