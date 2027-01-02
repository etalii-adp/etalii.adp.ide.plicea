/* What the popup an item is opened in does: it lies over the whole page for as long as it shows, and the description in
   it is read as Markdown and typed where it is read. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { useWritten, type Written } from '../../../../../../core/client/portal/tool/kit';
import { treeOf } from '../../../../../base/library-markdown/0.0.1/client/public';
import type { Item } from '../../format/board';
import { setSaid } from '../../format/operations';
import type { Drawing } from '../drawing';

/** Shows the popup over the page, which the page takes the keys back from once it is gone. */
export function usePopup(): RefObject<HTMLDialogElement | null> {
  const popup = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    popup.current?.showModal();
  }, []);
  return popup;
}

/** Whether a press is beside the popup, on what it lies over. */
export function isBeside({ clientX: x, clientY: y, currentTarget }: PointerEvent): boolean {
  const { left, right, top, bottom } = (currentTarget as Element).getBoundingClientRect();
  return x < left || x > right || y < top || y > bottom;
}

export interface Described {
  readonly written: Written;
  /* what is written, as Markdown reads it */
  readonly tree: ReturnType<typeof treeOf>;
  readonly typing: boolean;
  readonly type: () => void;
  readonly done: () => void;
  readonly leave: () => void;
  readonly field: RefObject<HTMLTextAreaElement | null>;
  /* ticks the checkbox of the step that starts at a place of the text, or clears it */
  readonly tick: (at: number, on: boolean) => void;
}
/** The text with the step that starts at a place of it ticked, or not. */
export function ticked(text: string, at: number, on: boolean): string {
  const box = /\[[ xX]\]/g;
  box.lastIndex = at;
  const found = box.exec(text);
  return found ? `${text.slice(0, found.index)}[${on ? 'x' : ' '}]${text.slice(found.index + 3)}` : text;
}
/** The description of an item, and the field it is typed in once it is pressed. */
export function useDescribed({ shown, state }: Drawing, item: Item): Described {
  const [typing, setTyping] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const kept = item.text ?? '';
  const keep = (text: string): Promise<void> =>
    shown.change(d => {
      setSaid(d, item.id, 'text', text);
    }, state.selecting.ids.join(' '));
  const written = useWritten(kept, keep);
  const tree = useMemo(() => treeOf(written.text), [written.text]);
  useLayoutEffect(() => {
    if (typing) {
      field.current?.focus();
    }
  }, [typing]);
  return {
    written,
    tree,
    typing,
    type: () => {
      if (!shown.locked) {
        setTyping(true);
      }
    },
    done: () => {
      written.done();
      setTyping(false);
    },
    leave: () => {
      written.leave();
      setTyping(false);
    },
    field,
    tick: (at, on) => {
      void keep(ticked(kept, at, on));
    },
  };
}
