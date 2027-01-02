/* What the panel an item is opened in does: which item it shows, and its description, which is read as Markdown and
   typed where it is read. */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { useWritten, type Written } from '../../../../../../core/client/portal/tool/kit';
import { treeOf } from '../../../../../base/library-markdown/0.0.1/client/public';
import type { Item } from '../../format/board';
import { setSaid } from '../../format/operations';
import type { Drawing } from '../drawing';

/** The item the panel shows: the one that is selected alone. */
export const openedItem = ({ state: { doc, selecting } }: Drawing): Item | undefined =>
  selecting.ids.length === 1 ? doc?.items.find(one => one.id === selecting.ids[0]) : undefined;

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
