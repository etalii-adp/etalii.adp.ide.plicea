/* What a page may use of jsPDF and svg2pdf.js (etalii.adp spec 120, FR-058, research R2): one PDF of drawings, a page
   each, loading both the first time it is asked for. A drawing's texts are written in the PDF's own serif font; a tool
   that draws in a font of its own turns those texts into outlines first. */

import type { PdfSize } from '../public';

export type { PdfSize } from '../public';

/* a page of a PDF: its drawing, and its size in millimetres */
export interface PdfPage extends PdfSize {
  readonly drawing: SVGSVGElement;
}

/* one PDF of the pages, in their order, as a file to save */
export async function pdfOf(pages: readonly PdfPage[], title?: string): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const first = pages[0];
  const pdf = new jsPDF({
    compress: true,
    unit: 'mm',
    format: first ? [first.width, first.height] : 'a4',
    orientation: first && first.width > first.height ? 'landscape' : 'portrait',
  });
  if (title) {
    pdf.setProperties({ title });
  }
  /* svg2pdf reads the styles of a drawing as a page has them, so each is in the page while it is written */
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden';
  document.body.append(holder);
  try {
    for (const [index, page] of pages.entries()) {
      if (index > 0) {
        pdf.addPage([page.width, page.height], page.width > page.height ? 'landscape' : 'portrait');
      }
      holder.replaceChildren(page.drawing);
      await svg2pdf(page.drawing, pdf, { x: 0, y: 0, width: page.width, height: page.height });
    }
  } finally {
    holder.remove();
  }
  return pdf.output('blob');
}
