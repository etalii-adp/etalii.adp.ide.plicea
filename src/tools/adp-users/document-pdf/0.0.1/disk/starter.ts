/* What a new PDF document starts with: no PDF file yet, which its page asks for, and nothing marked. */
import type { PdfDocument } from '../document';

export const newExampleFile = (): PdfDocument => ({ pdf: '', passages: [] });

/* What a new one starts with where the agent adds it: the same, since the agent names the PDF file itself. */
export const newEmptyFile = newExampleFile;
