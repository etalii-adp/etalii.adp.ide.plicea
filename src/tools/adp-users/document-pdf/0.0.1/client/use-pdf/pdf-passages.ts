/* The passages of a PDF document that are marked, the search through its words, its menus and its keys. */
import {
  type PdfPage,
  type PdfRange,
  boxesOf,
  findIn,
  rangeAt,
} from '../../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { PassageKind } from '../../document';
import { markPassage, removePassages } from '../../format/operations';
import { useMemo, useRef, useState } from 'preact/hooks';
import { PARAGRAPH, type PdfShown, SENTENCE, WAYS } from '../opened';
import { type Placed, letterAt, measured, pointAt, selectedText } from '../use-file';
import {
  KEYS,
  type MenuEntry,
  SELECT,
  addsToSelection,
  pickedOf,
  pressed,
  toggled,
  wayOfKey,
} from '../../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../../core/platform/present';
import type { PdfPages } from './pdf-pages';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface PdfPassages {
  readonly setPdf: (pdf: string) => void;
  readonly marking: 'sentence' | 'paragraph' | null;
  readonly hovered: { page: number; range: PdfRange } | null;
  readonly moved: (event: PointerEvent) => void;
  readonly left: () => void;
  readonly clicked: (event: MouseEvent) => void;
  readonly menu: (event: MouseEvent) => void;
  readonly copied: (event: ClipboardEvent) => void;
  readonly words: string;
  readonly look: (text: string) => void;
  readonly found: Array<PdfRange & { page: number }>;
  readonly foundAt: number;
  readonly goToFound: (at: number, places?: Array<PdfRange & { page: number }>) => void;
  readonly findBox: RefObject<HTMLInputElement | null>;
  readonly keys: { fields: boolean; keys: (event: KeyboardEvent) => boolean };
}

/* what it is handed */
interface PdfPassagesGiven extends Pick<PdfShown, 'locked' | 'change' | 'host' | 'item' | 'pick'> {
  readonly way: PdfShown['way'];
  readonly together: PdfShown['together'];
  readonly choose: PdfShown['choose'];
}

/** The passages of a PDF document that are marked, the search through its words, its menus and its keys. */
export function usePdfPassages(
  { locked, change, host, item, way, pick, together, choose }: PdfPassagesGiven,
  { pages, placed, selected, no, room, setChoosing, show, inSight, path }: PdfPages,
): PdfPassages {
  /* marks a stretch of a page, selects it, and links it where asked */
  const mark = (page: PdfPage, range: PdfRange, kind: PassageKind, link = false): void => {
    if (locked) {
      return;
    }
    let id = '';
    void change(
      to => void (id = markPassage(to, page, range, kind)),
      () => id,
    ).then(() => {
      getSelection()?.removeAllRanges();
      const entry = link && id ? host.links.entry(item, id) : null;
      if (entry && typeof entry === 'object' && 'action' in entry) {
        entry.action?.();
      }
    });
  };
  /* the sentence or paragraph a click would mark, shown under the pointer */
  const [hovered, setHovered] = useState<{ page: number; range: PdfRange } | null>(null);
  const marking = !locked && (way === SENTENCE || way === PARAGRAPH) ? way : null;
  const under = (event: MouseEvent, kind: 'sentence' | 'paragraph'): { page: PdfPage; range: PdfRange } | null => {
    const point = pointAt(event.clientX, event.clientY);
    const page = point && pages[point.page - 1];
    const at = point && page ? letterAt(page, point.x, point.y) : undefined;
    if (!page || at === undefined) {
      return null;
    }
    const list = kind === SENTENCE ? page.sentences : page.paragraphs;
    /* the space between two sentences is the one's before it */
    const range = rangeAt(list, at) ?? [...list].reverse().find(one => one.from <= at);
    return range ? { page, range } : null;
  };
  const passageAt = (event: MouseEvent): Placed | undefined => {
    const point = pointAt(event.clientX, event.clientY);
    return (
      (point &&
        placed
          .filter(
            one =>
              one.page === point.page &&
              one.boxes.some(
                box =>
                  point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height,
              ),
          )
          /* of passages over each other, the shortest */
          .sort((a, b) => a.range.to - a.range.from - (b.range.to - b.range.from))[0]) ??
      undefined
    );
  };
  const moved = (event: PointerEvent): void => {
    if (!marking || event.buttons) {
      return;
    }
    const found = under(event, marking);
    if (found?.page.number !== hovered?.page || found?.range !== hovered?.range) {
      setHovered(found && { page: found.page.number, range: found.range });
    }
  };
  const left = (): void => {
    setHovered(null);
  };
  /* the button that was pressed before the click: a selection that was drawn is no click */
  const clicked = (event: MouseEvent): void => {
    if (getSelection()?.isCollapsed === false) {
      return;
    }
    const passage = passageAt(event);
    if (marking && !passage) {
      const found = under(event, marking);
      if (found) {
        setHovered(null);
        mark(found.page, found.range, marking);
        return;
      }
    }
    pick(passage ? (addsToSelection(event) ? pickedOf(toggled(selected, passage.id)) : passage.id) : '');
  };
  const removeEntry = (ids: readonly string[]): MenuEntry => ({
    label: ids.length > 1 ? `Delete ${ids.length} Selected` : 'Delete',
    sub: 'The PDF file stays as it is',
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      void change(to => {
        removePassages(to, ids);
      }, '');
    },
  });
  /* what can be done where the right button was pressed: with the passage there, with the text that is selected, and with
     the sentence and the paragraph there */
  const entries = (event: MouseEvent): MenuEntry[] => {
    const made: MenuEntry[] = [];
    const passage = passageAt(event);
    if (passage) {
      const several = selected.length > 1 && selected.includes(passage.id);
      if (!several) {
        made.push(host.links.entry(item, passage.id, no));
      }
      made.push(removeEntry(several ? selected : [passage.id]), '-');
    }
    const chosen = selectedText(room.current, pages);
    const marks = (what: string, kind: PassageKind, page: PdfPage, range: PdfRange): MenuEntry[] => [
      {
        label: `Link ${what}`,
        icon: 'link',
        disabled: no,
        action: () => {
          mark(page, range, kind, true);
        },
      },
      {
        label: `Mark ${what}`,
        icon: 'quote',
        disabled: no,
        action: () => {
          mark(page, range, kind);
        },
      },
    ];
    if (chosen) {
      made.push(
        ...marks('Selection', 'text', chosen.page, chosen.range),
        {
          label: 'Copy',
          shortcut: KEYS.copy,
          icon: 'copy',
          action: () => void navigator.clipboard.writeText(chosen.page.text.slice(chosen.range.from, chosen.range.to)),
        },
        '-',
      );
    }
    const sentence = under(event, SENTENCE);
    if (sentence) {
      made.push(...marks('Sentence', SENTENCE, sentence.page, sentence.range));
    }
    const paragraph = under(event, PARAGRAPH);
    if (paragraph) {
      made.push(...marks('Paragraph', PARAGRAPH, paragraph.page, paragraph.range));
    }
    if (sentence ?? paragraph) {
      made.push('-');
    }
    made.push({
      label: 'Choose Another PDF File',
      icon: 'pdf',
      disabled: no,
      action: () => {
        setChoosing(true);
      },
    });
    const offered = together?.offer();
    return offered ? [...made, '-', offered] : made;
  };
  const menu = (event: MouseEvent): void => {
    event.preventDefault();
    const passage = passageAt(event);
    if (passage && !selected.includes(passage.id)) {
      pick(passage.id);
    }
    const [made, x, y] = [entries(event), event.clientX, event.clientY];
    host.shell.menu(made, x, y);
  };
  /* what is copied is what the page says, not the pieces a line of it is drawn in */
  const copied = (event: ClipboardEvent): void => {
    const chosen = selectedText(room.current, pages);
    if (chosen && event.clipboardData) {
      event.preventDefault();
      event.clipboardData.setData('text/plain', chosen.page.text.slice(chosen.range.from, chosen.range.to));
    }
  };
  /* the words that are looked for, where they are, and which of the places is shown */
  const [words, setWords] = useState('');
  const [foundAt, setFoundAt] = useState(0);
  const found = useMemo(
    () =>
      findIn(
        pages.flatMap(page => page ?? []),
        words,
      ),
    [words, pages],
  );
  const findBox = useRef<HTMLInputElement>(null);
  const goToFound = (at: number, places = found): void => {
    if (!places.length) {
      return;
    }
    const next = (at + places.length) % places.length;
    setFoundAt(next);
    const page = pages[nth(places, next).page - 1];
    show(nth(places, next).page, page && boxesOf(page, nth(places, next), measured)[0]);
  };
  const look = (text: string): void => {
    setWords(text);
    const places = findIn(
      pages.flatMap(page => page ?? []),
      text,
    );
    /* the first place from the page in sight on */
    const from = places.findIndex(one => one.page >= inSight);
    goToFound(Math.max(from, 0), places);
  };
  const keys = {
    fields: true,
    keys: (event: KeyboardEvent): boolean => {
      if (pressed(event, KEYS.findInDocument)) {
        findBox.current?.focus();
        findBox.current?.select();
        return true;
      }
      if (event.target instanceof HTMLInputElement) {
        return false;
      }
      if (pressed(event, KEYS.remove) && selected.length && !locked) {
        void change(to => {
          removePassages(to, selected);
        }, '');
        return true;
      }
      if (event.key === 'Escape') {
        if (marking) {
          choose?.(SELECT);
        } else {
          pick('');
        }
        return true;
      }
      const to = wayOfKey(event, WAYS);
      if (to && !locked) {
        choose?.(to);
        return true;
      }
      return false;
    },
  };
  /* another PDF file: the document names it, and what is marked is found again in it */
  const setPdf = (pdf: string): void => {
    setChoosing(false);
    if (pdf !== path) {
      void change(to => void (to.pdf = pdf));
    }
  };
  return {
    setPdf,
    marking,
    hovered,
    moved,
    left,
    clicked,
    menu,
    copied,
    words,
    look,
    found,
    foundAt,
    goToFound,
    findBox,
    keys,
  };
}
