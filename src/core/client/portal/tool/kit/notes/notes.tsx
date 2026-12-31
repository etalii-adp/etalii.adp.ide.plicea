/* The notes of a diagram, drawn on its plane (held-notes.ts says which there are). A tool draws the layer as the last
   thing on its plane, with where the plane has the place its notes are counted from, so that a plane that grows leaves
   each note beside what it is about. */
import type { VNode } from 'preact';
import type { Point } from '../../../../contract/types';
import { NOTE_COLORS } from '../../../../../platform/notes/notes';
import { StickyNotes } from '../controls/sticky.tsx';
import { type HeldNotes, useNotesHere } from './held-notes';
import { START, useNotesLayer } from './notes';

const Layer = ({ held, origin, wide }: { held: HeldNotes; origin: Point; wide: number }): VNode => {
  const { at, drawn, of } = useNotesLayer(held, { origin, wide });
  return (
    <>
      <span ref={at} hidden />
      <StickyNotes notes={drawn} of={of} colours={NOTE_COLORS} />
    </>
  );
};

/** The notes of the document that shows; nothing where its tool has none, as in a picture of it. One x of a note is as
    wide on the plane as wide says, one point where it says nothing. */
export const Notes = ({ origin = START, wide = 1 }: { origin?: Point; wide?: number }): VNode | null => {
  const held = useNotesHere();
  return held && <Layer held={held} origin={origin} wide={wide} />;
};
