/* The pages of a PDF document: reading them, how large they are drawn, and which are in sight. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Look, type Placed, type Reading, endOf, measured, useFile } from '../use-file';
import {
  type OpenPdf,
  type PdfBox,
  type PdfPage,
  boxesOf,
  locate,
} from '../../../../../libraries/library-pdf-reader/0.0.1/client/public';
import { GAP, LEAST, MOST, POINT, type PdfShown, SAME_SCALE } from '../opened';
import { type Presence, REVEAL, idsOf } from '../../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import type { PassageKind } from '../../document';

/** What the other parts of the page take from here. */
export interface PdfPages {
  readonly pages: ReadonlyArray<PdfPage | undefined>;
  readonly placed: readonly Placed[];
  readonly selected: string[];
  readonly no: 'The PDF document cannot be changed.' | null;
  readonly room: RefObject<HTMLDivElement | null>;
  readonly setChoosing: Dispatch<StateUpdater<boolean>>;
  readonly show: (page: number, box: PdfBox | undefined) => void;
  readonly inSight: number;
  readonly path: string;
  readonly file: OpenPdf | undefined;
  readonly done: boolean;
  readonly reading: Reading;
  readonly choosing: boolean;
  readonly passages: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly page: number;
    readonly quote: string;
    readonly before?: string;
    readonly after?: string;
    readonly kind: PassageKind;
  }>;
  readonly scale: number;
  readonly zoom: number;
  readonly zoomTo: (to: number | null) => void;
  readonly scrolled: () => void;
  readonly goToPage: (page: number) => void;
  readonly shared: Presence | null;
}

/* what it is handed */
interface PdfPagesGiven extends Pick<PdfShown, 'doc' | 'host' | 'item' | 'picked' | 'locked' | 'pick'> {
  readonly together: PdfShown['together'];
}

/** The pages of a PDF document: reading them, how large they are drawn, and which are in sight. */
export function usePdfPages({ doc, host, item, together, picked, locked, pick }: PdfPagesGiven): PdfPages {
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
  return {
    pages,
    placed,
    selected,
    no,
    room,
    setChoosing,
    show,
    inSight,
    path,
    file,
    done,
    reading,
    choosing,
    passages,
    scale,
    zoom,
    zoomTo,
    scrolled,
    goToPage,
    shared,
  };
}
