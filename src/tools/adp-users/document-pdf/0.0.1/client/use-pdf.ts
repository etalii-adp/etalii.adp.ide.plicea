/* What the view of a PDF document does: its pages, its zoom, choosing text and finding. */
import type { PdfShown } from './opened';
import type { DrawnPdf } from './use-file';
import { usePdfPages } from './use-pdf/pdf-pages';
import { usePdfPassages } from './use-pdf/pdf-passages';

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
  const pdfPages = usePdfPages({ doc, host, item, together, picked, locked, pick });
  const {
    pages,
    placed,
    selected,
    room,
    setChoosing,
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
  } = pdfPages;
  const {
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
  } = usePdfPassages({ locked, change, host, item, way, pick, together, choose }, pdfPages);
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
