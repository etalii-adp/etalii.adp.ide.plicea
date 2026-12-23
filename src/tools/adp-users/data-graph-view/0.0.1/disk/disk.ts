/* The file of a graph view: one `<name>.gview` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { GraphViewDocument } from '../document';

export const form = yamlForm<GraphViewDocument>({
  identified: false,
  empty: () => ({ query: '' }),
});
