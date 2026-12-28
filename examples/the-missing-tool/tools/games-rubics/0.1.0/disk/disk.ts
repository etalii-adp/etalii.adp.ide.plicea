/* The file of an item of Rubics Cube solver, in YAML: readable text, in which a turn can be typed too. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type ToolDocument } from '../document';

export const form = yamlForm<ToolDocument>({ identified: false, empty: emptyDocument });
