/* Where the page of a PDF document puts what lies over it. */

import type { PdfBox } from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
export const placedAt = (box: PdfBox, scale: number): string =>
  `left:${(box.x * scale).toFixed(1)}px;top:${(box.y * scale).toFixed(1)}px;width:${(box.width * scale).toFixed(1)}px;height:${(box.height * scale).toFixed(1)}px`;
