/* How a Sankey diagram is shared by a collaboration (spec 102): its nodes and flows, each an object of its own, and the
   keys of the whole diagram, one object more (objects.ts), and its file, which is YAML, as what a guest's page reads.
   Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { SankeyDocument } from '../../document';
import {
  isSankeyDocument,
  SANKEY_LINES,
  sankeyDocOf,
  sankeyNeedsIds,
  sankeySharedOf,
  type SankeyObject,
} from './objects';
import { form as disk } from '../../disk/disk';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<SankeyDocument, SankeyObject>({
    kind: 'process-sankey',
    fileKind: 'adp/process-sankey@0.0.1',
    called: 'Sankey diagram',
    lines: SANKEY_LINES,
    isDocument: isSankeyDocument,
    empty: () => ({ sankey: 1, nodes: [], flows: [] }),
    sharedOf: (doc, before) => sankeySharedOf(kit.ordersOf, doc, before),
    docOf: sankeyDocOf,
    rewrite: sankeyNeedsIds,
    wrong: 'A Sankey diagram has nodes and the flows between them.',
    text: disk.text,
  }),
);
