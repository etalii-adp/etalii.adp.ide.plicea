/* The file of an SDG evaluation: one `<name>.sdge.adp` in YAML beside the document it evaluates, as plan.sdge.adp beside
   plan.pdf, that says what the item is and holds the evaluation. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { SdgDocument } from '../document';
import { newEmptyFile } from './starter';

export const form = yamlForm<SdgDocument>({ identified: true, empty: newEmptyFile });
