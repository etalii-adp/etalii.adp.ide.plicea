/* How a cascading dependency graph is shared by a collaboration (spec 102): its elements and dependencies, each an
   object of its own (objects.ts), as collaborate's form of a JSON document shares them, and its file, the YAML of its
   .adp (disk/disk.ts), as what a guest's page reads and writes. Nothing here reads a disk, draws, or knows a
   network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { CascadingDocument } from '../../document';
import { readCascading, writeCascading } from '../../disk/disk';
import {
  CASCADING_LINES,
  cascadingDocOf,
  cascadingNeedsIds,
  cascadingSharedOf,
  isCascadingDocument,
  type CascadingObject,
  type CascadingShared,
} from './objects';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit => ({
  ...kit.jsonForm<CascadingDocument, CascadingObject>({
    kind: 'knowledge-cascading-dependency-graph',
    fileKind: 'adp/knowledge-cascading-dependency-graph@0.0.1',
    called: 'cascading dependency graph',
    lines: CASCADING_LINES,
    isDocument: isCascadingDocument,
    empty: () => ({ elements: [], dependencies: [] }),
    sharedOf: (doc, before) => cascadingSharedOf(kit.ordersOf, doc, before),
    docOf: cascadingDocOf,
    rewrite: cascadingNeedsIds,
    wrong: 'A cascading dependency graph has elements and the dependencies between them.',
  }),
  /* a guest's page reads and writes the graph as its file holds it */
  pageText: (identity, shared) => writeCascading(identity, cascadingDocOf(shared as CascadingShared)),
  pageDoc: text => {
    const read = readCascading(text);
    return 'error' in read ? read : { doc: read.graph };
  },
}));
