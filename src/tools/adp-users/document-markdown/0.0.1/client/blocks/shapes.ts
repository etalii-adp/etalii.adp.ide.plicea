/* The blocks a Markdown document is shown as. */
import type { ShownNode } from '../../../../../../core/client/portal/tool/kit';
import type { RootContent } from 'mdast';

/* A node as the rich view shows it (the kit's ShownNode). attrs holds what the view writes on the element to read it
   back: data-r the stretch of the block's text it was read from, counted from the start of the block, so that it
   holds while other blocks change; data-m the marker of a list, data-s the start of an ordered list, data-c whether an
   item is ticked, data-f and data-l the fence and the language of a code block, data-d the line under a table's
   header, data-h the address of a link or a picture, data-k what a part that is kept as it is was read as. */
export type Shown = ShownNode;

export type BlockKind = 'heading' | 'paragraph' | 'list' | 'quote' | 'code' | 'table' | 'rule' | 'html' | 'other';

export interface Block {
  /* where the block starts and ends in the text: the blocks cover the text without a gap */
  readonly from: number;
  readonly to: number;
  /* the stretch its node takes, from the start of the line it starts on; what is after it up to `to` is blank lines */
  readonly start: number;
  readonly end: number;
  readonly type: BlockKind;
  /* whether the rich view lets a person type in it and writes it back */
  readonly editable: boolean;
  readonly node: RootContent;
}
