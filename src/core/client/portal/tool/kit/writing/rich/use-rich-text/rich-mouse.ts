/* The mouse in a rich text box, its menu, and what is pasted into it. */
import { type RichBlock, type RichProps, typedOut, typesIn } from '../../rich';
import { useEffect, useRef } from 'preact/hooks';
import { caretLine } from '../../../together/carets';
import type { RichState } from './rich-state';
import type { RichTypingParts } from './rich-typing';

/** What the other parts of the page take from here. */
export interface RichMouse {
  readonly onClick: (event: MouseEvent) => void;
  readonly onFocusOut: (event: FocusEvent) => void;
  readonly onContextMenu: (event: MouseEvent) => void;
  readonly onPaste: (event: ClipboardEvent) => void;
}

/** The mouse in a rich text box, its menu, and what is pasted into it. */
export function useRichMouse<B extends RichBlock>(
  props: RichProps<B>,
  { goal, now, blockElement, locked, pending, settle, opened, together }: RichState<B>,
  { caretBlock }: RichTypingParts<B>,
): RichMouse {
  const onClick = (event: MouseEvent): void => {
    goal.current.x = null;
    const target = event.target as HTMLElement;
    const link = target.closest<HTMLElement>('a[data-h]');
    if (link && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      now.current.follow(link.dataset.h ?? '', { x: event.clientX, y: event.clientY });
      return;
    }
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const element = blockElement(target);
      if (!element || locked) {
        event.preventDefault();
        return;
      }
      if (pending.current && pending.current.element !== element) {
        settle();
      }
      typesIn(element);
      pending.current = { element, timer: 0 };
      settle(target.checked ? 'Tick' : 'Untick');
    }
  };
  const onFocusOut = (event: FocusEvent): void => {
    const element = blockElement(event.target as Node);
    if (!element) {
      return;
    }
    if (pending.current?.element === element) {
      settle('Typing', false, true);
    } else {
      /* a paragraph Enter opened in it, in which nothing was typed, goes with the caret */
      if (opened.current?.element === element) {
        opened.current.paragraph.remove();
        opened.current = null;
      }
      typedOut(element);
    }
  };
  /* where the caret is: told to whoever asked, and to the others where the document is shared (FR-037) */
  const reported = useRef<string | null>(null);
  const onSelection = (): void => {
    const place = caretBlock();
    const at = place ? { block: place.index, ...place.at } : null;
    now.current.caret?.(at);
    const tell = now.current.together;
    if (tell?.presence()) {
      const line = caretLine(at);
      if (line !== reported.current) {
        tell.report({ live: (reported.current = line) });
      }
    }
  };
  useEffect(() => {
    if (!props.caret && !together) {
      return;
    }
    document.addEventListener('selectionchange', onSelection);
    return () => {
      document.removeEventListener('selectionchange', onSelection);
    };
  }, [props.caret, together]);
  /* the context menu of the document: Collaborate, where the page offers it; elsewhere the browser's own */
  const onContextMenu = (event: MouseEvent): void => {
    const entry = together?.offer();
    if (!entry || !props.menu) {
      return;
    }
    event.preventDefault();
    props.menu([entry], event.clientX, event.clientY);
  };
  /* a paste is its text: nothing of what was copied comes in as HTML */
  const onPaste = (event: ClipboardEvent): void => {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '');
  };
  return { onClick, onFocusOut, onContextMenu, onPaste };
}
