/* The file of a map, in YAML: readable text, in which a find can be typed too. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type ToolDocument } from '../document';

export const form = yamlForm<ToolDocument>({ identified: false, empty: emptyDocument });
