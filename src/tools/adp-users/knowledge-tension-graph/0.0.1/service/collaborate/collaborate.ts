/* How a tension graph is shared by a collaboration (spec 102): its values, parties, wishes, influences and attempts,
   each an object of its own (objects.ts), and its file, which is YAML, as what a guest's page reads. How a graph moves
   once it is let go is of each page alone. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { TensionDocument } from '../../document';
import {
  TENSION_LINES,
  isTensionDocument,
  tensionDocOf,
  tensionNeedsIds,
  tensionSharedOf,
  type TensionObject,
} from './objects';
import { form as disk } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<TensionDocument, TensionObject>({
    kind: 'knowledge-tension-graph',
    fileKind: 'adp/knowledge-tension-graph@0.0.1',
    called: 'tension graph',
    lines: TENSION_LINES,
    isDocument: isTensionDocument,
    empty: newEmptyFile,
    sharedOf: (doc, before) => tensionSharedOf(kit.ordersOf, doc, before),
    docOf: tensionDocOf,
    rewrite: tensionNeedsIds,
    wrong: 'A tension graph has values, parties, wishes, influences and attempts.',
    text: disk.text,
  }),
);
