/* The notes of a document as a tool draws them on its own canvas, each where it is drawn (sticky.ts): what holds one is
   no box of its own. */
import type { VNode } from 'preact';
import { StickyNote } from '../writing/note.tsx';
import type { DrawnNote, StickyNotesOf } from './sticky';

export const StickyNotes = ({
  notes,
  of,
  colours,
}: {
  notes: readonly DrawnNote[];
  of: StickyNotesOf;
  colours: readonly string[];
}): VNode => {
  const now = new Date();
  return (
    <>
      {notes.map(drawn => (
        <div
          key={drawn.note.id}
          class="nheld"
          onPointerDown={event => {
            of.press(event, drawn.note.id);
          }}
          onContextMenu={event => {
            of.menuOf(drawn.note.id, event);
          }}
          onDblClick={event => {
            of.typeIn(drawn.note.id, event);
          }}
        >
          <StickyNote view={of.shownOf(drawn, now)} colours={colours} on={of.on} />
        </div>
      ))}
    </>
  );
};
