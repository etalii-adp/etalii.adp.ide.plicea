/* How a PDF document is shared by a collaboration (spec 102): its passages, each an object of its own (objects.ts), and
   its file, which is YAML, as what a guest's page reads. The PDF file itself is no part of that: a guest's page asks for its
   bytes, which it is sent up to a size, and beyond it shows what is marked.
   Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { PdfDocument } from '../../document';
import { isPdfDocument, PDF_LINES, pdfDocOf, pdfNeedsIds, pdfSharedOf, type PdfObject } from './objects';
import { form as disk } from '../../disk/disk';

export const form: Sharing = kit =>
  kit.jsonForm<PdfDocument, PdfObject>({
    kind: 'document-pdf',
    fileKind: 'adp/document-pdf@0.0.1',
    called: 'PDF document',
    lines: PDF_LINES,
    isDocument: isPdfDocument,
    empty: () => ({ pdf: '', passages: [] }),
    sharedOf: (doc, before) => pdfSharedOf(kit.ordersOf, doc, before),
    docOf: pdfDocOf,
    rewrite: pdfNeedsIds,
    wrong: 'A PDF document names a PDF file and holds the passages marked in it.',
    text: disk.text,
    bytes: doc => (doc.pdf ? [doc.pdf] : []),
  });
