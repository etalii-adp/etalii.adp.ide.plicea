/* What the view of a PDF document does: its pages, its zoom, choosing text and finding. */
import { GAP, LEAST, MOST, PARAGRAPH, POINT, type PdfShown, SAME_SCALE, SENTENCE, WAYS } from './opened';
import {
  type DrawnPdf,
  type Look,
  type Placed,
  endOf,
  letterAt,
  measured,
  pointAt,
  selectedText,
  useFile,
} from './use-file';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type PdfBox,
  type PdfPage,
  type PdfRange,
  boxesOf,
  findIn,
  locate,
  rangeAt,
} from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
import {
  KEYS,
  type MenuEntry,
  REVEAL,
  SELECT,
  addsToSelection,
  idsOf,
  pickedOf,
  pressed,
  toggled,
  wayOfKey,
} from '../../../../../core/client/portal/tool/kit';
import type { PassageKind } from '../document';
import { markPassage, removePassages } from './operations';
import { nth } from '../../../../../core/platform/present';

/* what PdfView shows and what its events do, worked out before it is drawn */
export function usePdf({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  up,
  together,
}: PdfShown): DrawnPdf {
  const passages = doc?.passages ?? [];
  const path = doc?.pdf ?? '';
  /* asked for another PDF file than the one it shows */
  const [choosing, setChoosing] = useState(false);
  const reading = useFile(
    host,
    item,
    path,
    passages.map(passage => passage.page),
  );
  const { file, pages, done } = reading;

  /* drawn again when what the others do in a collaboration of it changes */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(count => count + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;

  /* where each passage is: on its own page, and, once every page is read, wherever the file says it now */
  const placed = useMemo((): readonly Placed[] => {
    const read = pages.flatMap(page => page ?? []);
    const all: Placed[] = [];
    for (const [at, passage] of passages.entries()) {
      const own = pages[passage.page - 1];
      const found = (own && locate([own], passage)) ?? (done ? locate(read, passage) : undefined);
      const page = found && pages[found.page - 1];
      if (page) {
        const boxes = boxesOf(page, found, measured);
        const end = endOf(page, found, boxes, all);
        all.push({ id: passage.id, at, name: passage.name, page: found.page, range: found, boxes, end });
      }
    }
    return all;
  }, [pages, done, doc]);

  /* the size the pages are drawn at */
  const room = useRef<HTMLDivElement>(null);
  const key = `pdf-${item.id}`;
  const kept = useRef<Look>((host.shell.looked(key) as Look | null) ?? { zoom: null, top: 0 });
  const [zoomKept, setZoom] = useState<number | null>(kept.current.zoom);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) {
      return;
    }
    const watching = new ResizeObserver(() => {
      setWidth(element.clientWidth);
    });
    watching.observe(element);
    setWidth(element.clientWidth);
    return () => {
      watching.disconnect();
    };
  }, [!!file]);
  const widest = Math.max(1, ...(file?.sizes ?? []).map(size => size.width));
  const fitted = Math.max(LEAST, Math.min(2, (width - 2 * GAP) / (widest * POINT)));
  const zoom = zoomKept ?? fitted;
  const scale = zoom * POINT;
  const keep = (look: Partial<Look>): void => {
    kept.current = { ...kept.current, ...look };
    host.shell.look(key, kept.current);
  };
  const zoomTo = (to: number | null): void => {
    const next = to === null ? null : Math.max(LEAST, Math.min(MOST, to));
    keep({ zoom: next });
    setZoom(next);
  };
  /* what is in the middle of the room stays there when the pages are drawn at another size */
  const drawnAt = useRef(0);
  useLayoutEffect(() => {
    const element = room.current;
    if (!element || !file || !width) {
      return;
    }
    if (!drawnAt.current) {
      element.scrollTop = kept.current.top * scale;
    } else if (Math.abs(drawnAt.current - scale) > SAME_SCALE) {
      const middle = element.clientHeight / 2;
      element.scrollTop = ((element.scrollTop + middle) * scale) / drawnAt.current - middle;
    }
    drawnAt.current = scale;
  }, [scale, !!file, width]);
  /* Ctrl (or Cmd) and the wheel, and so a pinch of a touchpad, zoom */
  useEffect(() => {
    const element = room.current;
    if (!element) {
      return;
    }
    const wheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        zoomTo(zoom * Math.exp(-event.deltaY / 300));
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', wheel);
    };
  }, [zoom, !!file]);

  /* the page in sight, and where this page looks, told to the others of a collaboration */
  const [inSight, setInSight] = useState(1);
  const scrolled = (): void => {
    const element = room.current;
    if (!element) {
      return;
    }
    keep({ top: element.scrollTop / scale });
    const line = element.getBoundingClientRect().top + element.clientHeight / 3;
    let page = 1;
    for (const sheet of element.querySelectorAll<HTMLElement>('.pd-sheet')) {
      if (sheet.getBoundingClientRect().top <= line) {
        page = Number(sheet.dataset.page);
      }
    }
    setInSight(page);
    if (shared) {
      together?.report({ view: { x: 0, y: element.scrollTop / scale, zoom } });
    }
  };
  const goToPage = (page: number): void => {
    room.current?.querySelector(`.pd-sheet[data-page="${page}"]`)?.scrollIntoView({ block: 'start' });
  };
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    if (followed && room.current) {
      room.current.scrollTop = followed.y * scale;
    }
  }, [followed?.y]);

  /* what is selected of the passages, told to the others */
  const selected = idsOf(picked);
  useEffect(() => {
    if (shared) {
      together?.report({ selection: selected });
    }
  }, [!!shared, picked]);

  const no = locked ? 'The PDF document cannot be changed.' : null;
  /* brings a stretch of a page to the middle of the room */
  const show = (page: number, box: PdfBox | undefined): void => {
    const element = room.current;
    const sheet = element?.querySelector<HTMLElement>(`.pd-sheet[data-page="${page}"]`);
    if (element && sheet) {
      const top = sheet.offsetTop + (box ? (box.y + box.height / 2) * scale : 0);
      element.scrollTop = top - element.clientHeight / 2;
    }
  };
  /* a link that was followed to a passage: it is selected and shown in the middle (ide-links) */
  useEffect(() => {
    const element = room.current;
    if (!element) {
      return;
    }
    const reveal = (event: Event): void => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('[data-item]')?.dataset.item;
      const passage = placed.find(one => one.id === id);
      if (passage) {
        event.preventDefault();
        show(passage.page, passage.boxes[0]);
        pick(passage.id);
      }
    };
    element.addEventListener(REVEAL, reveal);
    return () => {
      element.removeEventListener(REVEAL, reveal);
    };
  });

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
    file,
    pages,
    done,
    failed: !!reading.failed,
    refused: reading.refused,
    choosing: !path || choosing,
    leaveChoosing: path
      ? () => {
          setChoosing(false);
        }
      : undefined,
    setPdf,
    passages,
    placed,
    room,
    scale,
    zoom,
    zoomTo,
    inSight,
    scrolled,
    goToPage,
    selected,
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
    shared,
    follow: (id: string | null) => {
      together?.follow(id);
    },
    up,
  };
}
