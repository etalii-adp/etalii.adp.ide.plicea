/* The file of a dependency graph: one `<name>.dgr` in YAML that holds the document; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { DependencyDocument } from '../document';

export const form = yamlForm<DependencyDocument>({
  identified: false,
  empty: () => ({ elements: [], relations: [] }),
});
