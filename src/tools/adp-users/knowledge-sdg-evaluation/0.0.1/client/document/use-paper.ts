/* What the Document view keeps while it shows: the words that are selected, how large the pages of a PDF file are drawn,
   and marking a passage. */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { OpenPdf } from '../../../../../libraries/library-pdf-reader/0.0.1/client/public';
import { markPassage, partOf } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';
import { type Marked, type Passage, type Stretch, selectedIn, underPoint } from './paper';
import type { SdgDrawn } from '../opened';

/* a point of a page is this many pixels at 100% */
const POINT = 96 / 72;
export const [LEAST, MOST, STEP] = [0.3, 4, 1.2];
/* the room beside a page for the notes and for the gap around both */
export const NOTES = 230;
const GAPS = 64;

export interface PaperState {
  readonly room: RefObject<HTMLDivElement | null>;
  readonly marks: ReadonlyArray<Marked & { passage: Passage }>;
  /* the words that are selected, and where the button that marks them stands */
  readonly chosen: { readonly stretch: Stretch; readonly x: number; readonly y: number } | null;
  readonly letGo: () => void;
  readonly mark: (stretch: Stretch, link?: boolean) => void;
  readonly menu: (event: MouseEvent) => void;
  readonly scale: number;
  readonly zoom: number;
  readonly zoomTo: (to: number | null) => void;
  readonly goTo: (block: number) => void;
}

/** What the Document view keeps while it shows. */
export function usePaper({ shown, state, edits, doc }: SdgDrawn): PaperState {
  const { host, item, locked, change } = shown;
  const { reading, sections, sought, no } = state;
  const { source, file } = reading;
  const room = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<PaperState['chosen']>(null);
  const [zoomed, setZoom] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const marks = useMemo(
    () =>
      doc.passages.flatMap(passage => {
        const place = sections.places.get(passage.id);
        return place ? [{ id: passage.id, place, passage }] : [];
      }),
    [sections, doc.passages],
  );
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
  }, [!!source]);
  const widest = Math.max(1, ...(file?.sizes ?? []).map(size => size.width));
  const zoom = zoomed ?? Math.max(LEAST, Math.min(2, (width - NOTES - GAPS) / (widest * POINT)));
  /* a passage that is sought comes to the middle, once the pages are as large as they are drawn */
  useEffect(() => {
    const part = sought && partOf(sought.element);
    const id =
      part?.what === 'v' ? doc.verdicts.find(one => one.id === part.id)?.passage : part?.what === 'p' ? part.id : '';
    if (id && width) {
      room.current?.querySelector(`[data-el="p:${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' });
    }
  }, [sought?.times, !!width]);
  const letGo = (): void => {
    const stretch = locked ? null : selectedIn(room.current, source);
    const box = stretch && getSelection()?.getRangeAt(0).getBoundingClientRect();
    const own = room.current?.getBoundingClientRect();
    setChosen(
      stretch && box && own && room.current
        ? {
            stretch,
            x: box.left - own.left + room.current.scrollLeft,
            y: box.bottom - own.top + room.current.scrollTop + 6,
          }
        : null,
    );
  };
  const mark: PaperState['mark'] = (stretch, link) => {
    if (locked || !source) {
      return;
    }
    let element = '';
    void change(
      d => void (element = markPassage(d, source, stretch)),
      () => element,
    ).then(() => {
      getSelection()?.removeAllRanges();
      setChosen(null);
      const entry = link && element ? host.links.entry(item, element.slice(2)) : null;
      if (entry && typeof entry === 'object' && 'action' in entry) {
        entry.action?.();
      }
    });
  };
  const menu: PaperState['menu'] = event => {
    const element = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined;
    const selected = selectedIn(room.current, source);
    const { sentence, paragraph } = underPoint(source, event.clientX, event.clientY);
    const entries = (what: string, stretch: Stretch | null | undefined): MenuEntry[] =>
      stretch
        ? [
            {
              label: `Mark ${what}`,
              icon: 'quote',
              disabled: no,
              action: () => {
                mark(stretch);
              },
            },
            {
              label: `Link ${what}`,
              icon: 'link',
              disabled: no,
              action: () => {
                mark(stretch, true);
              },
            },
          ]
        : [];
    const made = [
      ...entries('Selection', selected),
      ...(selected ? [] : [...entries('Sentence', sentence), ...entries('Paragraph', paragraph)]),
    ];
    edits.menu(event, element, made.length ? [...made, '-'] : []);
  };
  return {
    room,
    marks,
    chosen,
    letGo,
    mark,
    menu,
    zoom,
    scale: zoom * POINT,
    zoomTo: to => {
      setZoom(to === null ? null : Math.max(LEAST, Math.min(MOST, to)));
    },
    goTo: block => {
      const at = source?.blocks[block];
      const element =
        room.current?.querySelector(`[data-block="${block}"]`) ??
        room.current?.querySelector(`[data-page="${at?.page ?? 1}"]`);
      element?.scrollIntoView({ block: 'start' });
    },
  };
}

/* the most pixels a page is drawn in, so that a large page far zoomed in does not take all the memory there is */
const MOST_PIXELS = 24_000_000;
/** Draws a page of a PDF file while it is near the sight: what was drawn stays until it is drawn at another size. */
export function useInk(
  file: OpenPdf,
  page: number,
  scale: number,
): {
  sheet: RefObject<HTMLDivElement | null>;
  ink: RefObject<HTMLDivElement | null>;
  near: boolean;
} {
  const sheet = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!sheet.current) {
      return;
    }
    const watching = new IntersectionObserver(
      seen => {
        setNear(!!seen.at(-1)?.isIntersecting);
      },
      { root: sheet.current.closest('.sdg-paper'), rootMargin: '75% 0px' },
    );
    watching.observe(sheet.current);
    return () => {
      watching.disconnect();
    };
  }, [file, page]);
  useEffect(() => {
    if (!near) {
      ink.current?.replaceChildren();
      return;
    }
    const size = nth(file.sizes, page - 1);
    const sharp = Math.min(scale * devicePixelRatio, Math.sqrt(MOST_PIXELS / (size.width * size.height)));
    const canvas = document.createElement('canvas');
    let drawing: ReturnType<OpenPdf['draw']> | undefined;
    /* a page that is drawn already waits until the zooming is over */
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
