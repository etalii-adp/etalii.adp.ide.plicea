/* What the field that searches a board does, and the list of its tags and people under it: it opens while the field has
   the focus, goes on with what is typed, and is walked by the arrows. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { type Mark, suggested, withMark } from '../../format/search';

export interface Finding {
  readonly at: RefObject<HTMLSpanElement | null>;
  readonly list: readonly Mark[];
  /* where the list is, under the field; nothing while it is closed */
  readonly place: { readonly left: number; readonly top: number; readonly width: number } | null;
  readonly chosen: number;
  readonly open: () => void;
  readonly shut: () => void;
  readonly typed: (words: string) => void;
  readonly choose: (mark: Mark) => void;
  readonly key: (event: KeyboardEvent) => void;
}

/** What the field does with what is typed, and which marks it offers. */
export function useFind(words: string, search: (words: string) => void, marks: readonly Mark[]): Finding {
  const at = useRef<HTMLSpanElement>(null);
  const [opened, setOpened] = useState(false);
  const [chosen, setChosen] = useState(-1);
  const [place, setPlace] = useState<Finding['place']>(null);
  const list = suggested(marks, words);
  const shows = opened && list.length > 0;
  useLayoutEffect(() => {
    const box = shows ? at.current?.getBoundingClientRect() : undefined;
    setPlace(box ? { left: box.left, top: box.bottom + 4, width: box.width } : null);
  }, [shows]);
  useLayoutEffect(() => {
    at.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);
  const open = (): void => {
    setOpened(true);
    setChosen(-1);
  };
  const shut = (): void => {
    setOpened(false);
  };
  const choose = (mark: Mark): void => {
    search(withMark(words, mark));
    setChosen(-1);
  };
  return {
    at,
    list,
    place: shows ? place : null,
    chosen,
    open,
    shut,
    typed: to => {
      search(to);
      open();
    },
    choose,
    key: event => {
      const mark = list[chosen];
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (by && list.length) {
        setOpened(true);
        setChosen((chosen + by + list.length + (chosen < 0 && by < 0 ? 1 : 0)) % list.length);
      } else if (event.key === 'Enter' && shows && mark) {
        choose(mark);
      } else if (event.key === 'Escape' && (shows || words)) {
        /* first the list goes, then what is searched for */
        if (shows) {
          shut();
        } else {
          search('');
        }
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
