/* The file of a tension graph: one `<name>.adp` in YAML that says what the document is and holds it. A
   `<name>.tg` of before, which holds the document alone, is read as well. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { TensionDocument } from '../document';

export const form = yamlForm<TensionDocument>({
  identified: true,
  empty: () => ({ values: [], parties: [], wishes: [], influences: [], attempts: [] }),
});
