/* What is wrong in a PDF document beside what keeps its tool from reading it: the PDF file it shows is not there, is no
   PDF file or is locked, and a passage it keeps that the file no longer says. The service checks it whenever the
   document or the PDF file changes. A document that names no PDF file yet is no fault: its page asks for one. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { locate, readPdf } from '../../../../../libraries/library-pdf-reader/0.0.1/public';
import { isPdfDocument } from '../collaborate/objects';

export const checks: FindingChecks = async ({ document, besideBytes }) => {
  if (!isPdfDocument(document)) {
    return [];
  }
  const found: Finding[] = [];
  const seen = new Set<string>();
  for (const { id, name } of document.passages) {
    if (seen.has(id)) {
      found.push({ message: `Two passages have the id ${id}, the second of them "${name}"`, severity: 'error' });
    }
    seen.add(id);
  }
  if (!document.pdf) {
    return found;
  }
  if (!/\.pdf$/i.test(document.pdf)) {
    return [
      ...found,
      { message: `"${document.pdf}" is no PDF file: its name does not end in .pdf`, severity: 'error' },
    ];
  }
  if (!besideBytes) {
    return found;
  }
  const bytes = await besideBytes(document.pdf);
  if (!bytes) {
    return [
      ...found,
      { message: `The PDF file "${document.pdf}" is not there: choose another in the document`, severity: 'error' },
    ];
  }
  try {
    const { pages } = await readPdf(bytes);
    for (const passage of document.passages) {
      if (!locate(pages, passage)) {
        found.push({
          message: `"${passage.name}" is no longer in the PDF file: its text on page ${passage.page} was changed or taken out`,
          severity: 'warning',
        });
      }
    }
  } catch (error) {
    found.push({
      message: `The PDF file "${document.pdf}" is not shown: ${error instanceof Error ? error.message : String(error)}`,
      severity: 'error',
    });
  }
  return found;
};
