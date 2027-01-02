/* The file of a target audience personas diagram: one `<name>.adp` in YAML that says what the document is and holds
   it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { PersonasDocument } from '../document';
import { newEmptyFile } from './starter';

export const form = yamlForm<PersonasDocument>({ identified: true, empty: newEmptyFile });
