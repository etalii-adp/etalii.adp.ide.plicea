/* What the popup of a level's accepted tools looks like (etalii.adp spec 110, contracts/accepts-popup.md): a filter
   field, the kinds of the catalogue in groups, each with its icon, its label and a check box, and under them what
   stays of a kind that is no longer accepted. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import type { KindInfo } from '../types';
import { KindPicker } from './kind-picker.tsx';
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
  <KindPicker
    heading={`Tools ${name} accepts`}
    placeholder="Filter tools"
    groups={groups}
    note={note}
    filter={on.filter}
    line={kind => (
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
    )}
  />
);
