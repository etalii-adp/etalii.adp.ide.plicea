/* What the field of rich text does: typing, its marks, its caret, pasting and undo. */
import type { DrawnRichText, RichBlock, RichProps } from '../rich';
import { useRichState } from './use-rich-text/rich-state';
import { makeRichTyping } from './use-rich-text/rich-typing';
import { useRichMouse } from './use-rich-text/rich-mouse';

/* what RichText shows and what its events do, worked out before it is drawn */
export function useRichText<B extends RichBlock>(props: RichProps<B>): DrawnRichText<B> {
  const richState = useRichState(props);
  const { locked, root, together, text, format, shared, others, blocks, drawn, redrawn } = richState;
  const richTyping = makeRichTyping(richState);
  const { onInput, mark, form, onKeyDown } = richTyping;
  const { onClick, onFocusOut, onContextMenu, onPaste } = useRichMouse(props, richState, richTyping);
  return {
    text,
    format,
    together,
    shared,
    locked,
    others,
    blocks,
    drawn,
    again: redrawn,
    root,
    onInput,
    mark,
    form,
    onKeyDown,
    onClick,
    onFocusOut,
    onContextMenu,
    onPaste,
    props,
  };
}
