/* The file of a hype cycle graph: one `<name>.ghg` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { HypeGraphDocument } from '../document';

export const form = yamlForm<HypeGraphDocument>({
  identified: false,
  empty: () => ({ trends: [], triggers: [], influences: [] }),
});
