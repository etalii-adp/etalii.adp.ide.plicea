/* What a note on a canvas looks like: the note every tool with notes draws (tool/kit/writing/note.tsx), with, for a note of
   an item, the item's name over its text and a button that shows the item as its card again in the place of Delete. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import { StickyNote } from '../../tool/kit/writing/note.tsx';
import type { Format } from '../../tool/kit/writing/note';
import { iconColour, KINDS } from '../kinds';
import type { NoteView, NoteActions } from './notes/free-place';
import { nonEmpty, present } from '../../../../platform/present';

export type { Format };

/* colours are the colours a note can have, by name */
export const NoteCard = ({
  view,
  colours,
  on,
}: {
  view: NoteView;
  colours: readonly string[];
  on: NoteActions;
}): VNode => {
  const { note, item } = view;
  return (
    <StickyNote
      view={{
        ...view,
        id: note.id,
        colour: note.colour,
        author: note.author,
        addedAt: note.addedAt,
        ...(item
          ? {
              head: {
                shows: ico(
                  nonEmpty(item.icon) ?? present(KINDS[item.kind], 'KINDS[item.kind]').icon,
                  'c-' + iconColour(item),
                ),
                title: `${item.name}: its text is its own file`,
                name: item.name,
              },
              /* a note of an item is not deleted: the item shows as its card again */
              removal: {
                do: 'card',
                title: 'Show as Card',
                icon: ico(present(KINDS[item.kind], 'KINDS[item.kind]').icon),
              },
              /* a note of an item is where arrows to that item end: it is found by its place, as the item's card is */
              data: { i: view.place, of: item.id },
            }
          : {}),
      }}
      colours={colours}
      on={on}
    />
  );
};
