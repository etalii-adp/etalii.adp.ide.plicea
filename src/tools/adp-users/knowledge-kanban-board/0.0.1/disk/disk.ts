/* The file of a Kanban board: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { KanbanDocument } from '../document';
import { newEmptyFile } from './starter';

export const form = yamlForm<KanbanDocument>({ identified: true, empty: newEmptyFile });
