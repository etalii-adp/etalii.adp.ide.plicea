/* The file of a technology radar: one `<name>.radar` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { HypeCycleDocument } from '../document';

export const form = yamlForm<HypeCycleDocument>({
  identified: false,
  empty: () => ({ trends: [] }),
});
