/* How an organization structure is shared by a collaboration (spec 102): its units and lines, each an object of its own
   (objects.ts), and its file, which is YAML, as what a guest's page reads. Nothing here reads a disk, draws, or knows a
   network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { OrgDocument } from '../../document';
import { ORG_LINES, isOrgDocument, orgDocOf, orgNeedsIds, orgSharedOf, type OrgObject } from './objects';
import { form as disk } from '../../disk/disk';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<OrgDocument, OrgObject>({
    kind: 'knowledge-org-structure',
    fileKind: 'adp/knowledge-org-structure@0.0.1',
    called: 'organization structure',
    lines: ORG_LINES,
    isDocument: isOrgDocument,
    empty: () => ({ units: [], lines: [] }),
    sharedOf: (doc, before) => orgSharedOf(kit.ordersOf, doc, before),
    docOf: orgDocOf,
    rewrite: orgNeedsIds,
    wrong: 'An organization structure has units and the lines between them.',
    text: disk.text,
  }),
);
