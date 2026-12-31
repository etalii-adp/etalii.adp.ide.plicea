/* How an .adpt file is shared by a collaboration (spec 102): every line of it a part of its own, and each tool it needs
   as well, so that two people who fill in two fields keep both changes. The code of the tool is files of its own. */
import { knownAs } from '../../../../../../core/platform/fields';
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from '../../disk/disk';
import { type BuilderDocument, emptyDocument, type NeededTool } from '../../document';
import { isBuilderDocument } from '../../format/findings';

export const form: Sharing = kit =>
  kit.partsForm<BuilderDocument>({
    kind: 'code-tool-builder',
    fileKind: 'adp/code-tool-builder@0.0.1',
    called: 'Tool builder',
    isDocument: isBuilderDocument,
    empty: emptyDocument,
    partsOf: ({ needs = [], ...said }) => [
      ...Object.entries(said).map(([key, value]) => ({ list: 'said', key, value: { value } })),
      ...needs.map(value => ({ list: 'needs', key: value.tool, value })),
    ],
    docOf: parts => ({
      ...knownAs<BuilderDocument>(
        Object.fromEntries(
          parts.flatMap(part => (part.list === 'said' ? [[part.key, (part.value as { value: unknown }).value]] : [])),
        ),
      ),
      needs: parts.flatMap(part => (part.list === 'needs' ? [part.value as NeededTool] : [])),
    }),
    text: disk.text,
  });
