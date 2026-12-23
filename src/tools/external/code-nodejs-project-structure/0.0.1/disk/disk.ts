/* The file of the structure of a Node.js project: one `<name>.structure.adp` in YAML that says what the document is and
   holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyCanvas, type StructureDocument } from '../../../../libraries/library-project-structure/0.0.1/disk/public';

export const form = yamlForm<StructureDocument>({ identified: true, empty: emptyCanvas });
