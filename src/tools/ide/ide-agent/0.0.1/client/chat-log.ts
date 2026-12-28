/* Where the log of a conversation stands (Peter, 2026-12-28). It shows its end and follows what is said there, until
   the person scrolls back to read: then it stays where they are, with an arrow that leads to the end again. A browser
   forgets how far an element was scrolled when the element is taken off the page or put in another place, as the tool
   window is when another one shows in its place or another document takes the area; so the log keeps it itself, and
   takes it up again as soon as it shows. */
import type { RefObject } from 'preact';
import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { atEnd } from '../../../../../core/client/common/tool/kit';

/** What the log and its arrow are given: whether the end is out of sight, and what leads there. */
export interface ChatLog {
  ref: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  away: boolean;
  toEnd: () => void;
}

/* how large the log is, to tell a person who scrolls from a browser that moves it with its size */
const sizeOf = (log: HTMLElement): string => `${log.clientWidth} ${log.clientHeight}`;

/** Keeps the place of the log. `at` names what it shows, and shows the end each time it is another: a conversation
    that opens, or a question that is asked in it; `starts` says that it shows a new conversation, read from its top. */
export function useChatLog(at: string, starts: boolean): ChatLog {
  const ref = useRef<HTMLDivElement>(null);
  const place = useRef({ follows: false, top: 0, at: '', starts: true, size: '' });
  const [away, setAway] = useState(false);

  /* takes up its place again; there is nothing to take up while it is out of sight, where it has no height */
  const settle = useCallback((): void => {
    const log = ref.current;
    if (!log?.clientHeight) {
      return;
    }
    const kept = place.current;
    kept.size = sizeOf(log);
    log.scrollTop = kept.follows ? log.scrollHeight : kept.top;
    kept.follows ||= !kept.starts && atEnd(log);
    kept.top = log.scrollTop;
    setAway(!kept.follows && !kept.starts);
  }, []);

  useLayoutEffect(() => {
    if (place.current.at !== at || place.current.starts !== starts) {
      place.current = { follows: !starts, top: 0, at, starts, size: '' };
    }
    settle();
  });
  /* it shows again, or the window or the field under it took another height */
  useLayoutEffect(() => {
    const log = ref.current;
    if (!log) {
      return;
    }
    const sizes = new ResizeObserver(settle);
    sizes.observe(log);
    return () => {
      sizes.disconnect();
    };
  }, [settle]);

  return {
    ref,
    onScroll: () => {
      const log = ref.current;
      const kept = place.current;
      /* put in another place or given another size, it is where the browser left it: settle follows and puts it right */
      if (!log?.clientHeight || kept.size !== sizeOf(log)) {
        return;
      }
      /* only scrolling back stops it from following: on its way to the end it is not there yet either */
      kept.follows = !kept.starts && (atEnd(log) || (kept.follows && log.scrollTop >= kept.top));
      kept.top = log.scrollTop;
      setAway(!kept.follows && !kept.starts);
    },
    away,
    toEnd: () => {
      const log = ref.current;
      place.current.follows = true;
      log?.focus({ preventScroll: true });
      settle();
    },
  };
}
