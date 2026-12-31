/* How a dependency graph is shared by a collaboration (spec 102): its nodes and dependencies, each an object of its own
   (objects.ts), and its file, which is YAML, as what a guest's page reads. Nothing here reads a disk, draws, or knows a
   network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { DependencyDocument } from '../../document';
import {
  DEPENDENCY_LINES,
  dependenciesNeedIds,
  dependencyDocOf,
  dependencySharedOf,
  isDependencyDocument,
  type DependencyObject,
} from './objects';
import { form as disk } from '../../disk/disk';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<DependencyDocument, DependencyObject>({
    kind: 'knowledge-dependency-graph',
    fileKind: 'adp/knowledge-dependency-graph@0.0.1',
    called: 'dependency graph',
    lines: DEPENDENCY_LINES,
    isDocument: isDependencyDocument,
    empty: () => ({ elements: [], relations: [] }),
    sharedOf: (doc, before) => dependencySharedOf(kit.ordersOf, doc, before),
    docOf: dependencyDocOf,
    rewrite: dependenciesNeedIds,
    wrong: 'A dependency graph has nodes and the dependencies between them.',
    text: disk.text,
  }),
);
