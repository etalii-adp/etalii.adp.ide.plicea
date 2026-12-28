/* What the Search of the New menu looks like: the popup of the accepted tools (kind-picker.tsx), where a line is chosen
   rather than ticked. A kind that cannot be added now says why. */
import type { VNode } from 'preact';
import { ico } from '../../../symbols';
import type { KindInfo } from '../../types';
import { KindPicker } from '../../dialogs/kind-picker.tsx';

export const SearchNew = ({
  name,
  groups,
  note,
  refused,
  filter,
  enter,
  choose,
}: {
  name: string;
  groups: ReadonlyArray<readonly [title: string, kinds: readonly KindInfo[]]>;
  note: string;
  refused: (kind: KindInfo) => string | null;
  filter: (text: string) => void;
  enter: () => void;
  choose: (kind: KindInfo) => void;
}): VNode => (
  <KindPicker
    heading={`New in ${name}`}
    placeholder="Search tools"
    groups={groups}
    note={note}
    filter={filter}
    enter={enter}
    line={kind => {
      const why = refused(kind);
      return (
        <button
          class="ap-kind"
          key={kind.name}
          data-kind={kind.name}
          disabled={!!why}
          title={why ?? undefined}
          onClick={() => {
            choose(kind);
          }}
        >
          {ico(kind.icon, 'c-' + kind.colour)}
          <span>{kind.label}</span>
          {why ? <span class="why">{why}</span> : ''}
        </button>
      );
    }}
  />
);
