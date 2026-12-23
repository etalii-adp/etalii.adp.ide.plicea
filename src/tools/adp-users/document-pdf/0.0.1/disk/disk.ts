/* The file of a PDF document: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { PdfDocument } from '../document';

export const form = yamlForm<PdfDocument>({
  identified: true,
  empty: () => ({ pdf: '', passages: [] }),
});
