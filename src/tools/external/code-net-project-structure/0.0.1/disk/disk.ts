/* The file of the structure of a .NET project: one `<name>.structure.adp` in YAML that says what the document is and
   holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { StructureDocument } from '../document';

export const form = yamlForm<StructureDocument>({
  identified: true,
  empty: () => ({ elements: [], relations: [] }),
});
