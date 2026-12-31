/* The file of a writing system, in YAML: readable text, in which a sign or a rule can be typed too. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type ToolDocument } from '../document';

export const form = yamlForm<ToolDocument>({ identified: false, empty: emptyDocument });
