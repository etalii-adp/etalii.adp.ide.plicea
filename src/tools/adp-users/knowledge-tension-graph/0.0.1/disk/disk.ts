/* The file of a tension graph: one `<name>.tg` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { TensionDocument } from '../document';

export const form = yamlForm<TensionDocument>({
  identified: false,
  empty: () => ({ values: [], parties: [], wishes: [], influences: [], attempts: [] }),
});
