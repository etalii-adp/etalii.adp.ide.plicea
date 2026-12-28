/* One page as it is drawn, and choosing the file a document shows. */
import type { OpenPdf } from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { RefObject } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { nth } from '../../../../../core/platform/present';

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
        setNear(nth(seen, seen.length - 1).isIntersecting);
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
    const size = nth(file.sizes, page - 1);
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
