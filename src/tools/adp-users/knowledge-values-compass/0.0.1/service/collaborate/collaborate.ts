/* How a values compass is shared by a collaboration (spec 102): its values and comparisons, each an object of its own,
   and what it asks, one object more (objects.ts), and its file, which is YAML, as what a guest's page reads. Which two
   values a page asks about is of each page alone. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { CompassDocument } from '../../document';
import {
  COMPASS_LINES,
  type CompassObject,
  compassDocOf,
  compassNeedsIds,
  compassSharedOf,
  isCompassDocument,
} from './objects';
import { form as disk } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<CompassDocument, CompassObject>({
    kind: 'knowledge-values-compass',
    fileKind: 'adp/knowledge-values-compass@0.0.1',
    called: 'values compass',
    lines: COMPASS_LINES,
    isDocument: isCompassDocument,
    empty: newEmptyFile,
    sharedOf: (doc, before) => compassSharedOf(kit.ordersOf, doc, before),
    docOf: compassDocOf,
    rewrite: compassNeedsIds,
    wrong: 'A values compass has values and the comparisons between them.',
    text: disk.text,
  }),
);
