/* How a target audience personas diagram is shared by a collaboration (spec 102): its parts (objects.ts), its notes, and
   its file, which is YAML, as what a guest's page reads. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { PersonasDocument } from '../../document';
import { form as disk } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';
import { docOf, isPersonas, partsOf } from './objects';

export const form: Sharing = sharedWithNotes(kit =>
  kit.partsForm<PersonasDocument>({
    kind: 'knowledge-target-audience-personas',
    fileKind: 'adp/knowledge-target-audience-personas@0.0.1',
    called: 'target audience personas diagram',
    isDocument: isPersonas,
    empty: newEmptyFile,
    partsOf,
    docOf,
    text: disk.text,
  }),
);
