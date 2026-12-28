/* The file of an item of Switching plan, in YAML, a line to a step, so that git merges what two people changed. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type ToolDocument } from '../document';

export const form = yamlForm<ToolDocument>({ identified: false, empty: emptyDocument });
