/* The notes of a mind map, as a canvas has them (the note of the tool kit): a click selects one, a double click or
   Enter types in it as Markdown, with the bar's buttons and keys to format it, a drag moves it, its corner resizes it,
   a colour of its bar colours it, and Delete takes it away. A note that is selected is marked as an element of the map
   is, by n: and its id, so that the Properties show it. Every change is a change of the document, one step of Undo. */
import type { VNode } from 'preact';
import { NOTE_COLOURS } from './operations';
import { StickyNote } from '../../../../../core/client/common/tool/kit';
import type { DrawnNote, Notes } from './notes';

/* the notes of the map that shows, each where it is drawn */
export const DrawnNotes = ({ notes, of }: { notes: readonly DrawnNote[]; of: Notes }): VNode => {
  const now = new Date();
  return (
    <>
      {notes.map(drawn => (
        <div
          key={drawn.note.id}
          class="km-note"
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
          <StickyNote view={of.shownOf(drawn, now)} colours={NOTE_COLOURS} on={of.on} />
        </div>
      ))}
    </>
  );
};
