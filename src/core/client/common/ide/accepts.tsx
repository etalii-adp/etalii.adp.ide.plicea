/* What the popup of a level's accepted tools looks like (etalii.adp spec 110, contracts/accepts-popup.md): a filter
   field, the kinds of the catalogue in groups, each with its icon, its label and a check box, and under them what
   stays of a kind that is no longer accepted. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import type { KindInfo } from './types';
import type { AcceptsActions } from './accepts-shared';

export const AcceptsPicker = ({
  name,
  groups,
  accepted,
  note,
  on,
}: {
  name: string;
  groups: ReadonlyArray<readonly [title: string, kinds: readonly KindInfo[]]>;
  accepted: ReadonlySet<string>;
  note: string;
  on: AcceptsActions;
}): VNode => (
  <div
    class="menu apick"
    role="presentation"
    onKeyDown={event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
        return;
      }
      const boxes = [...event.currentTarget.querySelectorAll<HTMLInputElement>('input')];
      const at = boxes.indexOf(document.activeElement as HTMLInputElement);
      boxes[Math.max(0, Math.min(boxes.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
      event.preventDefault();
    }}
  >
    <div class="mhead">{`Tools ${name} accepts`}</div>
    <div class="ip-top">
      <input
        class="in"
        id="ap-q"
        placeholder="Filter tools"
        aria-label="Filter tools"
        autocomplete="off"
        onInput={event => {
          on.filter(event.currentTarget.value);
        }}
      />
    </div>
    <div class="ap-list">
      {groups.map(([title, kinds]) => (
        <section key={title}>
          <h6>{title}</h6>
          {kinds.map(kind => (
            <label class="ap-kind" key={kind.name} data-kind={kind.name}>
              <input
                type="checkbox"
                checked={accepted.has(kind.name)}
                onChange={() => {
                  on.toggle(kind.name);
                }}
              />
              {ico(kind.icon, 'c-' + kind.colour)}
              {kind.label}
            </label>
          ))}
        </section>
      ))}
    </div>
    {note && <div class="ap-note">{note}</div>}
  </div>
);
