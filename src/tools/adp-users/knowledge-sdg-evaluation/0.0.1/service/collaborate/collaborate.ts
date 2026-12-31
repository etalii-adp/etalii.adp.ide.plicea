/* How an SDG evaluation is shared by a collaboration (spec 102): its passages, verdicts, tensions and targets, each an
   object of its own (objects.ts), and its file, which is YAML, as what a guest's page reads. The document that is
   evaluated is no part of that: a guest's page asks for its bytes, which it is sent up to a size. Nothing here reads a
   disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { SdgDocument } from '../../document';
import { form as disk } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isSdgDocument, SDG_LINES, sdgDocOf, sdgNeedsIds, sdgSharedOf, type SdgObject } from './objects';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<SdgDocument, SdgObject>({
    kind: 'knowledge-sdg-evaluation',
    fileKind: 'adp/knowledge-sdg-evaluation@0.0.1',
    called: 'SDG evaluation',
    lines: SDG_LINES,
    isDocument: isSdgDocument,
    empty: newEmptyFile,
    sharedOf: (doc, before) => sdgSharedOf(kit.ordersOf, doc, before),
    docOf: sdgDocOf,
    rewrite: sdgNeedsIds,
    wrong:
      'An SDG evaluation names a document and holds passages, verdicts, targets without a connection, and tensions.',
    text: disk.text,
    bytes: doc => (doc.document ? [doc.document] : []),
  }),
);
