/* How Switching plan is shared by a collaboration: each step a part of its own, so that two people who change two steps keep
   both changes. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from '../../disk/disk';
import { emptyDocument, isToolDocument, type Step, type ToolDocument } from '../../document';

export const form: Sharing = kit =>
  kit.partsForm<ToolDocument>({
    kind: 'switching-plan',
    fileKind: 'adp/switching-plan@0.1.0',
    called: 'Switching plan',
    isDocument: isToolDocument,
    empty: emptyDocument,
    partsOf: doc => doc.steps.map(value => ({ list: 'steps', key: value.id, value })),
    docOf: parts => ({ steps: parts.map(part => part.value as Step) }),
    text: disk.text,
  });
