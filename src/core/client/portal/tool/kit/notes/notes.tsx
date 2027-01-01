/* The notes of a diagram, drawn on its plane (held-notes.ts says which there are). A tool draws the layer as the last
   thing on its plane, with where the plane has the place its notes are counted from, so that a plane that grows leaves
   each note beside what it is about. */
import type { VNode } from 'preact';
import type { Point } from '../../../../contract/types';
import { NOTE_COLORS } from '../../../../../platform/notes/notes';
import { StickyNotes } from '../controls/sticky.tsx';
import { type HeldNotes, type NotesPlane, useNotesHere } from './held-notes';
import { START, useNotesLayer } from './notes';

const Layer = ({ held, ...counted }: { held: HeldNotes } & Omit<NotesPlane, 'high'>): VNode => {
  const { at, drawn, of } = useNotesLayer(held, counted);
  return (
    <>
      <span ref={at} hidden />
      <StickyNotes notes={drawn} of={of} colors={NOTE_COLORS} />
    </>
  );
};

/** The notes of the document that shows; nothing where its tool has none, as in a picture of it. One x of a note is as
    wide on the plane as wide says and one y as far down as tall says, one point where they say nothing; timed says that
    an x is a time. */
export const Notes = ({
  origin = START,
  wide = 1,
  tall = 1,
  timed = false,
}: {
  origin?: Point;
  wide?: number;
  tall?: number;
  timed?: boolean;
}): VNode | null => {
  const held = useNotesHere();
  return held && <Layer held={held} origin={origin} wide={wide} tall={tall} timed={timed} />;
};
