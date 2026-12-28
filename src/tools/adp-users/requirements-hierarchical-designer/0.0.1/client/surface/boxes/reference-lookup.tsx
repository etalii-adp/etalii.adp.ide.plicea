import type { VNode } from 'preact';
import { SearchList } from '../lists/search-list.tsx';
import { REFERENCE_LOOKUP, type ReferenceLookupProps, useReferenceLookup } from './reference-lookup';

/**
 * The lookup `#` opens in a description (FR-017): the levels and entries of the same document by number and title,
 * narrowed by either as the person types, on the Knowledge designer's searchable list. It takes the focus at once, so
 * typing goes on in it.
 */
export function ReferenceLookup(props: ReferenceLookupProps): VNode {
  const { onPick, onClose, onLeave } = props;
  const { ref, items } = useReferenceLookup(props);
  return (
    <div
      ref={ref}
      class={REFERENCE_LOOKUP}
      role="presentation"
      onClick={event => {
        event.stopPropagation();
      }}
      onDblClick={event => event.stopPropagation()}
      onFocusOut={event => {
        if (!(event.relatedTarget instanceof Node && ref.current?.contains(event.relatedTarget))) {
          onLeave(event);
        }
      }}
    >
      <SearchList
        label="Refer to"
        items={items}
        selected={[]}
        placeholder="Number or title"
        onPick={onPick}
        onClose={onClose}
      />
    </div>
  );
}
