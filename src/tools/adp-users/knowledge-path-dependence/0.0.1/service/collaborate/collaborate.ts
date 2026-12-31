/* How a path dependency graph is shared by a collaboration (spec 102): its steps, its ways and what gives it gravity,
   each an object of its own (objects.ts), and its file, which is YAML, as what a guest's page reads. Where the main
   path goes is worked out by each page from the same values. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { PathDocument } from '../../document';
import { PATH_LINES, type PathObject, isPathDocument, pathDocOf, pathNeedsIds, pathSharedOf } from './objects';
import { form as disk } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<PathDocument, PathObject>({
    kind: 'knowledge-path-dependence',
    fileKind: 'adp/knowledge-path-dependence@0.0.1',
    called: 'path dependency graph',
    lines: PATH_LINES,
    isDocument: isPathDocument,
    empty: newEmptyFile,
    sharedOf: (doc, before) => pathSharedOf(kit.ordersOf, doc, before),
    docOf: pathDocOf,
    rewrite: pathNeedsIds,
    wrong: 'A path dependency graph has steps, ways between them and gravity.',
    text: disk.text,
  }),
);
