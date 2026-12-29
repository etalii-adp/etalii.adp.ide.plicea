/* How a cube is shared by a collaboration: as one part. A turn only means something after the turns before it, so two
   halves of two changes never come together to a cube that nobody made. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from '../../disk/disk';
import { emptyDocument, isToolDocument, type ToolDocument } from '../../document';

export const form: Sharing = kit =>
  kit.partsForm<ToolDocument>({
    kind: 'games-rubics',
    fileKind: 'adp/games-rubics@0.1.0',
    called: 'Rubics Cube solver',
    isDocument: isToolDocument,
    empty: emptyDocument,
    partsOf: doc => [{ list: 'cube', key: 'cube', value: doc }],
    docOf: parts => (parts[0]?.value as ToolDocument | undefined) ?? emptyDocument(),
    text: disk.text,
  });
