/* How a socio-technical configuration is shared by a collaboration (spec 102): its topics, rings, segments, elements
   and likenesses, each an object of its own (objects.ts), and its file, which is YAML, as what a guest's page reads.
   What two topics share is counted by each page from the same elements. Nothing here reads a disk, draws, or knows a
   network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { ConfigDocument } from '../../document';
import {
  CONFIG_LINES,
  type ConfigObject,
  configDocOf,
  configNeedsIds,
  configSharedOf,
  isConfigDocument,
} from './objects';
import { form as disk } from '../../disk/disk';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<ConfigDocument, ConfigObject>({
    kind: 'knowledge-socio-technical-configuration',
    fileKind: 'adp/knowledge-socio-technical-configuration@0.0.1',
    called: 'socio-technical configuration',
    lines: CONFIG_LINES,
    isDocument: isConfigDocument,
    empty: () => ({ rings: [], segments: [], topics: [], elements: [], alike: [] }),
    sharedOf: (doc, before) => configSharedOf(kit.ordersOf, doc, before),
    docOf: configDocOf,
    rewrite: configNeedsIds,
    wrong: 'A socio-technical configuration has rings, segments, topics, elements and what is alike.',
    text: disk.text,
  }),
);
