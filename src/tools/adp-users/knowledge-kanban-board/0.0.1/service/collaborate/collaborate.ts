/* How a Kanban board is shared by a collaboration (spec 102): its parts (objects.ts), and its file, which is YAML, as
   what a guest's page reads. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { KanbanDocument } from '../../document';
import { form as disk } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { docOf, isBoard, partsOf } from './objects';

export const form: Sharing = kit =>
  kit.partsForm<KanbanDocument>({
    kind: 'knowledge-kanban-board',
    fileKind: 'adp/knowledge-kanban-board@0.0.1',
    called: 'Kanban board',
    isDocument: isBoard,
    empty: newEmptyFile,
    partsOf,
    docOf,
    text: disk.text,
  });
