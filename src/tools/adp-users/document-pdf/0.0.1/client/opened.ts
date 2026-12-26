/* What the PDF document's tool is made of beside what it draws (opened.tsx): the PDF file it reads, where each passage is on
   the pages now, the ways to work (Select, Sentence and Paragraph), what a click, a selection and a right click do, and
   the Properties of a passage. */
import type { RefObject } from 'preact';
import type { VNode } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  idsOf,
  KEYS,
  pressed,
  REVEAL,
  SELECT,
  selectEntry,
  toolBy,
  typed,
  wayOfKey,
  addsToSelection,
  toggled,
  pickedOf,
  type Doing,
  type Item,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import {
  boxesOf,
  findIn,
  locate,
  openPdf,
  rangeAt,
  trimmed,
  type OpenPdf,
  type PdfBox,
  type PdfPage,
  type PdfPiece,
  type PdfRange,
} from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { PassageKind, PdfDocument } from '../document';
import { KIND_LABELS, markPassage, removePassages } from './operations';

/* what a collaboration of the document lets the tool ask and say, as the page's host has it */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
type PdfShown = Shown<PdfDocument> & { together?: Together };

const SENTENCE = 'sentence';
const PARAGRAPH = 'paragraph';
/* the ways to work, as the Toolbox shows them */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry('Drag over the text to select it; a click selects a marked passage, a right click links it'),
      {
        id: SENTENCE,
        label: 'Sentence',
        icon: 'text',
        colour: 'amber',
        key: 'S',
        hint: 'Click a sentence to mark it, so that it can be linked',
      },
      {
        id: PARAGRAPH,
        label: 'Paragraph',
        icon: 'note',
        colour: 'amber',
        key: 'P',
        hint: 'Click a paragraph to mark it, so that it can be linked',
      },
    ],
  },
];

const EMPTY = (): PdfDocument => ({ pdf: '', passages: [] });

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ PdfView }: { PdfView: (props: PdfShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PdfDocument>({
      View: given =>
        PdfView({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: EMPTY,
      ways: WAYS,
      selection: {
        all: doc => doc.passages.map(passage => passage.id),
        remove: (doc, elements) => {
          removePassages(doc, elements);
        },
      },
      sheet: (doc, element, { change, locked, item }) => {
        const passage = doc.passages.find(one => one.id === element);
        if (!passage) {
          return null;
        }
        return {
          icon: 'quote',
          colour: 'amber',
          title: passage.name,
          subtitle: KIND_LABELS[passage.kind],
          groups: [
            [
              'Passage',
              [
                [
                  'Name',
                  typed(
                    passage.name,
                    name =>
                      void change(to => {
                        const found = to.passages.find(one => one.id === element);
                        if (found) {
                          found.name = name.trim() || found.name;
                        }
                      }),
                    locked,
                  ),
                ],
                ['Page', String(passage.page)],
                ['Text', passage.quote],
                ['In', item.name],
              ],
            ],
            !locked && [
              'Change',
              [
                [
                  '',
                  {
                    action: 'Remove passage',
                    icon: 'x',
                    run: () =>
                      void change(to => {
                        removePassages(to, [element]);
                      }, ''),
                  },
                ],
              ],
            ],
          ],
        };
      },
    }),
  );

/* ---- the PDF file ------------------------------------------------------------------------------------------------ */

/* a point of a PDF, 1/72 of an inch, in pixels of the page at 100% */
const POINT = 96 / 72;
/* two sizes nearer than this are drawn the same */
const SAME_SCALE = 1e-6;
export const LEAST = 0.25;
export const MOST = 5;
export const STEP = 1.2;
/* the room around and between the pages, in pixels */
export const GAP = 16;

/* a file as it is read: the file, the text of the pages read so far, by their places, and whether that is all */
interface Reading {
  readonly path: string;
  readonly file?: OpenPdf;
  readonly pages: ReadonlyArray<PdfPage | undefined>;
  readonly done: boolean;
  readonly failed?: boolean;
  /* why a guest of a collaboration was not sent it, as the host says */
  readonly refused?: string;
}

/* Reads the PDF file a document names, and the text of its pages one after another: those with a passage first, so that a
   link to one finds it soon. Another name reads another file, and the file is let go when the tool is left. */
function useFile(host: ToolHost, item: Item, path: string, marked: readonly number[]): Reading {
  const [reading, setReading] = useState<Reading>({ path, pages: [], done: false });
  useEffect(() => {
    let left = false as boolean;
    const isLeft = (): boolean => left;
    let file: OpenPdf | undefined;
    setReading({ path, pages: [], done: false });
    if (!path) {
      return;
    }
    const read = async (): Promise<void> => {
      const opened = await openPdf(await host.hierarchy.bytes(item, path));
      if (left) {
        opened.close();
        return;
      }
      file = opened;
      const pages: Array<PdfPage | undefined> = opened.sizes.map(() => undefined);
      const say = (done: boolean): void => {
        setReading({ path, file: opened, pages: [...pages], done });
      };
      say(false);
      const all = opened.sizes.map((_, at) => at + 1);
      const order = [...all.filter(page => marked.includes(page)), ...all.filter(page => !marked.includes(page))];
      let said = performance.now();
      for (const [at, page] of order.entries()) {
        const text = await opened.text(page);
        if (isLeft()) {
          return;
        }
        pages[page - 1] = text;
        /* said once the pages with a passage are read, and then a few times a second */
        if (at + 1 === order.length || at + 1 === new Set(marked).size || performance.now() - said > 300) {
          said = performance.now();
          say(at + 1 === order.length);
        }
      }
    };
    read().catch((error: unknown) => {
      if (!left) {
        const refused = host.service.forGuest && error instanceof Error ? { refused: error.message } : {};
        setReading({ path, pages: [], done: true, failed: true, ...refused });
      }
    });
    return () => {
      left = true;
      file?.close();
    };
  }, [item.id, path]);
  return reading.path === path ? reading : { path, pages: [], done: false };
}

/* how wide a text is in the letters its spans are drawn in, for the place of a letter in a piece */
let ruler: CanvasRenderingContext2D | null | undefined;
export const measured = (text: string): number => {
  if (ruler === undefined) {
    ruler = document.createElement('canvas').getContext('2d');
    if (ruler) {
      ruler.font = '20px sans-serif';
    }
  }
  return ruler ? ruler.measureText(text).width : text.length;
};

/* where a passage is on the pages now */
export interface Placed {
  readonly id: string;
  readonly at: number;
  readonly name: string;
  readonly page: number;
  readonly range: PdfRange;
  readonly boxes: readonly PdfBox[];
  /* where its link icon goes: after its last word, or in the margin beside that line where more text follows on it */
  readonly end: { readonly x: number; readonly y: number };
}
/* the room a link icon takes in the margin, in points */
const ICON = 12;
/* where the link icon of a passage goes, beside those that are there already */
function endOf(page: PdfPage, range: PdfRange, boxes: readonly PdfBox[], there: readonly Placed[]): Placed['end'] {
  const last = boxes[boxes.length - 1];
  if (!last) {
    return { x: 0, y: 0 };
  }
  const y = last.y + last.height / 2;
  const paragraph = rangeAt(page.paragraphs, range.from) ?? range;
  const lines = boxesOf(page, paragraph, measured);
  const line = lines.find(box => y > box.y && y < box.y + box.height && box.x + box.width > last.x + last.width + 2);
  let x = line ? Math.max(...lines.map(box => box.x + box.width)) : last.x + last.width;
  while (there.some(one => one.page === page.number && Math.abs(one.end.y - y) < 4 && Math.abs(one.end.x - x) < 6)) {
    x += ICON;
  }
  return { x, y };
}
/* how a person looks at the document in this browser: the zoom, null for fitted to the width */
interface Look {
  readonly zoom: number | null;
  readonly top: number;
}

/* the page an element is on, and where on it a place of the window is, in points */
function pointAt(clientX: number, clientY: number): { page: number; x: number; y: number; sheet: HTMLElement } | null {
  const sheet = document.elementsFromPoint(clientX, clientY).find(one => one.classList.contains('pd-sheet'));
  if (!(sheet instanceof HTMLElement)) {
    return null;
  }
  const box = sheet.getBoundingClientRect();
  const scale = Number(sheet.dataset.scale) || 1;
  return { page: Number(sheet.dataset.page), x: (clientX - box.left) / scale, y: (clientY - box.top) / scale, sheet };
}
/* the letter of a page at a place on it, or the nearest of the line there; nothing beside the text */
function letterAt(page: PdfPage, x: number, y: number): number | undefined {
  const near = (piece: PdfPiece): boolean =>
    y >= piece.base - piece.size * 1.05 &&
    y <= piece.base + piece.size * 0.4 &&
    x >= piece.x - piece.size * 0.6 &&
    x <= piece.x + piece.width + piece.size * 0.6;
  const piece = page.pieces.filter(one => one.text.trim()).find(near);
  if (!piece) {
    /* between the lines of a paragraph it is the paragraph's all the same */
    return undefined;
  }
  const share = Math.max(0, Math.min(0.999, (x - piece.x) / (piece.width || 1)));
  return piece.from + Math.floor(share * piece.text.length);
}

/* the text a person selected on a page: its stretch, of the page the selection starts on */
function selectedText(room: HTMLElement | null, pages: Reading['pages']): { page: PdfPage; range: PdfRange } | null {
  const selection = getSelection();
  if (!room || !selection || selection.isCollapsed || !selection.rangeCount) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!room.contains(range.startContainer) && !room.contains(range.endContainer)) {
    return null;
  }
  const spans = [...room.querySelectorAll<HTMLElement>('.pd-text [data-from]')].filter(span =>
    range.intersectsNode(span),
  );
  const sheet = spans[0]?.closest<HTMLElement>('.pd-sheet');
  const page = pages[Number(sheet?.dataset.page) - 1];
  if (!sheet || !page) {
    return null;
  }
  const own = spans.filter(span => sheet.contains(span));
  const [start, end] = [own[0], own[own.length - 1]];
  const from = Number(start.dataset.from) + (start.contains(range.startContainer) ? range.startOffset : 0);
  const to = Number(end.dataset.from) + (end.contains(range.endContainer) ? range.endOffset : end.textContent.length);
  const found = trimmed(page.text, { from, to });
  return found.to > found.from ? { page, range: found } : null;
}

/* ---- the view ---------------------------------------------------------------------------------------------------- */

/* what Pdf is drawn with (usePdf) */
export interface DrawnPdf {
  file: OpenPdf | undefined;
  pages: ReadonlyArray<PdfPage | undefined>;
  done: boolean;
  failed: boolean;
  refused: string | undefined;
  choosing: boolean;
  leaveChoosing: (() => void) | undefined;
  setPdf: (pdf: string) => void;
  passages: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly page: number;
    readonly quote: string;
    readonly before?: string;
    readonly after?: string;
    readonly kind: PassageKind;
  }>;
  placed: readonly Placed[];
  room: RefObject<HTMLDivElement | null>;
  scale: number;
  zoom: number;
  zoomTo: (to: number | null) => void;
  inSight: number;
  scrolled: () => void;
  goToPage: (page: number) => void;
  selected: string[];
  marking: string | null;
  hovered: { page: number; range: PdfRange } | null;
  moved: (event: PointerEvent) => void;
  left: () => void;
  clicked: (event: MouseEvent) => void;
  menu: (event: MouseEvent) => void;
  copied: (event: ClipboardEvent) => void;
  words: string;
  look: (text: string) => void;
  found: Array<PdfRange & { page: number }>;
  foundAt: number;
  goToFound: (at: number, places?: Array<PdfRange & { page: number }>) => void;
  findBox: RefObject<HTMLInputElement | null>;
  keys: { fields: boolean; keys: (event: KeyboardEvent) => boolean };
  shared: Presence | null;
  follow: (id: string | null) => void;
  up: (() => void) | undefined;
}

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
          .sort((a, b) => a.range.to - a.range.from - (b.range.to - b.range.from))[0]) ||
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
    const page = pages[places[next].page - 1];
    show(places[next].page, page && boxesOf(page, places[next], measured)[0]);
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

/* ---- a page ------------------------------------------------------------------------------------------------------ */

/* the most pixels a page is drawn in, so that a large page far zoomed in does not take all the memory there is */
const MOST_PIXELS = 24_000_000;

/* Draws a page while it is near the sight, in as many pixels as the screen has for it, and answers whether it is: what
   was drawn stays, stretched, until the page is drawn at its new size. */
export function useSheet(
  file: OpenPdf,
  page: number,
  scale: number,
): { sheet: RefObject<HTMLDivElement | null>; ink: RefObject<HTMLDivElement | null>; near: boolean } {
  const sheet = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = sheet.current;
    if (!element) {
      return;
    }
    const watching = new IntersectionObserver(
      seen => {
        setNear(seen[seen.length - 1].isIntersecting);
      },
      { root: element.closest('.pd-room'), rootMargin: '75% 0px' },
    );
    watching.observe(element);
    return () => {
      watching.disconnect();
    };
  }, [file, page]);
  useEffect(() => {
    if (!near) {
      ink.current?.replaceChildren();
      return;
    }
    const size = file.sizes[page - 1];
    const sharp = Math.min(scale * devicePixelRatio, Math.sqrt(MOST_PIXELS / (size.width * size.height)));
    const canvas = document.createElement('canvas');
    let drawing: ReturnType<OpenPdf['draw']> | undefined;
    /* a page drawn already waits until the zooming is over */
    const wait = setTimeout(
      () => {
        drawing = file.draw(page, canvas, sharp);
        void drawing.done.then(finished => {
          if (finished) {
            ink.current?.replaceChildren(canvas);
          }
        });
      },
      ink.current?.firstChild ? 150 : 0,
    );
    return () => {
      clearTimeout(wait);
      drawing?.cancel();
    };
  }, [near, file, page, scale]);
  return { sheet, ink, near };
}

/* ---- choosing a PDF file ------------------------------------------------------------------------------------------ */

/* the largest PDF file that is added from the computer, as the storage takes it */
const MOST_BYTES = 100 * 1024 * 1024;

/* the PDF files of the project, and adding one from the computer */
export function useChooser(
  host: ToolHost,
  item: Item,
  set: (path: string) => void,
): {
  files: readonly string[] | undefined;
  busy: boolean;
  over: boolean;
  add: (file: File | undefined) => Promise<void>;
  dragged: (event: DragEvent) => void;
  away: () => void;
  dropped: (event: DragEvent) => void;
} {
  const [files, setFiles] = useState<readonly string[] | undefined>();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    let left = false as boolean;
    host.hierarchy.filesEnding(item, '.pdf').then(
      found => {
        if (!left) {
          setFiles(found);
        }
      },
      () => {
        if (!left) {
          setFiles([]);
        }
      },
    );
    return () => {
      left = true;
    };
  }, [item.id]);
  const add = useCallback(
    async (file: File | undefined): Promise<void> => {
      if (!file) {
        return;
      }
      if (!/\.pdf$/i.test(file.name)) {
        host.problems.failed(item, `${file.name} is no PDF file.`);
        return;
      }
      if (file.size > MOST_BYTES) {
        host.problems.failed(item, `${file.name} is larger than 100 MB, and is not added.`);
        return;
      }
      setBusy(true);
      try {
        const path = await host.hierarchy.addFile(item, file.name, new Uint8Array(await file.arrayBuffer()));
        if (path) {
          set(path);
        }
      } finally {
        setBusy(false);
      }
    },
    [item.id, set],
  );
  return {
    files,
    busy,
    over,
    add,
    dragged: (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
        setOver(true);
      }
    },
    away: () => {
      setOver(false);
    },
    dropped: (event: DragEvent): void => {
      event.preventDefault();
      setOver(false);
      void add(event.dataTransfer?.files[0]);
    },
  };
}
