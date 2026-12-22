/* What the Properties show of a PDF document beside what they show of every item: the PDF file it shows, by its path from
   the folder the document is in, written into the document as one command that Undo takes back, and how much of it is
   marked. */
import { typed, type Item, type PropGroup, type ToolHost } from '../../../../../core/client/common/tool/kit';
import type { PdfDocument } from '../document';

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const doc = host.hierarchy.doc<PdfDocument>(item);
  if (!doc || !Array.isArray(doc.passages)) {
    return false;
  }
  const locked = !!(host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item));
  return [
    'PDF document',
    [
      [
        'PDF file',
        {
          ...typed(
            doc.pdf,
            pdf =>
              void host.shell.edit<PdfDocument>(item, { pdf: '', passages: [] }, to => {
                to.pdf = pdf.trim().replace(/\\/g, '/');
              }),
            locked,
          ),
          hint: 'Policy.pdf',
        },
      ],
      ['Passages', String(doc.passages.length)],
    ],
  ];
};
