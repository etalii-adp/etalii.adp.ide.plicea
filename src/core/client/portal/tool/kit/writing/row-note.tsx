/* What a row of a tree says after its item's name, smaller and in gray: how many files an item or a changelist holds,
   the folder a file is in, the view a level has of its own (Peter, 2026-12-15: "the labels behind the elements are not
   correctly aligned with the text of the name label"). A row centers what it holds, so a smaller text on its own would
   stand in the middle of the row, higher than the name's text. The note is a line in the name's size, centered as the
   name is, and its smaller text stands on that line's baseline, which is the name's (portal/css/base.css). Every tree
   draws what it says after a name as a RowNote. */
import type { ComponentChildren, VNode } from 'preact';

export const RowNote = ({
  children,
  title,
  boxed = false,
  mono = false,
}: {
  children: ComponentChildren;
  title?: string;
  /* in a thin box, as the Explorer shows the view a level has of its own */
  boxed?: boolean;
  /* in the typeface of file names */
  mono?: boolean;
}): VNode => (
  <span class="row-note" title={title}>
    <small class={(boxed ? 'tag' : '') + (mono ? ' mono' : '') || undefined}>{children}</small>
  </span>
);
