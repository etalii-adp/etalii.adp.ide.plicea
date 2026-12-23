/* How the canvas of a project's structure is shared by a collaboration (spec 102): its elements and arrows, each an
   object of its own (objects.ts), and its file, which is YAML, as what a guest's page reads. Nothing here reads a disk,
   draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { StructureDocument } from '../../document';
import {
  isStructureDocument,
  needsIds,
  STRUCTURE_LINES,
  structureDocOf,
  structureSharedOf,
  type StructureObject,
} from './objects';
import { form as disk } from '../../disk/disk';

export const form: Sharing = kit =>
  kit.jsonForm<StructureDocument, StructureObject>({
    kind: 'netstructure',
    fileKind: 'adp/code-net-project-structure@0.0.1',
    called: 'project structure',
    lines: STRUCTURE_LINES,
    isDocument: isStructureDocument,
    empty: () => ({ elements: [], relations: [] }),
    sharedOf: (doc, before) => structureSharedOf(kit.ordersOf, doc, before),
    docOf: structureDocOf,
    rewrite: needsIds,
    wrong: 'A project structure has elements and the relations between them.',
    text: disk.text,
  });
