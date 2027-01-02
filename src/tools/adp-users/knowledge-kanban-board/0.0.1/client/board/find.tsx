/* The field beside the breadcrumbs that searches a board, with the tags of the board and who its items are assigned to
   under it, each with how many items have it, so that a person finds them without knowing them. */
import type { VNode } from 'preact';
import { Search } from '../../../../../../core/client/portal/tool/kit';
import type { Mark } from '../../format/search';
import { useFind } from './find';

export const Find = ({
  words,
  search,
  marks,
}: {
  words: string;
  search: (words: string) => void;
  marks: readonly Mark[];
}): VNode => {
  const { at, list, place, chosen, open, shut, typed, choose, key } = useFind(words, search, marks);
  return (
    <span class="kb-find" ref={at} onFocusIn={open} onFocusOut={shut} onKeyDown={key}>
      <Search value={words} find={typed} label="Search the items, or pick a tag" says="Search or pick a tag" />
      {place ? (
        <div
          class="kb-marks"
          role="listbox"
          aria-label="Tags and people"
          style={`left:${place.left}px;top:${place.top}px;min-width:${place.width}px`}
        >
          {list.map((mark, index) => (
            <div
              key={mark.word}
              class="kb-mark-row"
              role="option"
              aria-selected={index === chosen}
              data-mark={mark.word}
              onPointerDown={event => {
                /* the field keeps the focus */
                event.preventDefault();
                choose(mark);
              }}
            >
              <span>{mark.word}</span>
              <small>{mark.count}</small>
            </div>
          ))}
        </div>
      ) : (
        ''
      )}
    </span>
  );
};
