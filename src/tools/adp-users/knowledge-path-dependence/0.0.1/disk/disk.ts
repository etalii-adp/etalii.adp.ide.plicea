/* The file of a path dependency graph: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { PathDocument } from '../document';

export const form = yamlForm<PathDocument>({
  identified: true,
  empty: () => ({ steps: [], ways: [], gravity: [] }),
});
