/* How the canvas of a project's structure is shared by a collaboration (spec 102): its elements and arrows, each an
   object of its own (objects.ts), and its file, which is YAML, as what a guest's page reads. Nothing here reads a disk,
   draws, or knows a network. */
import type { Sharing } from '../../../ide/ide-collaboration/0.0.1/public';
import type { StructureDocument } from './document';
import {
  isStructureDocument,
  needsIds,
  STRUCTURE_LINES,
  structureDocOf,
  structureSharedOf,
  type StructureObject,
} from './figures/objects';
import type { TextForm } from '../../../../core/platform/disk';
import type { StructureLanguage } from './language';
import { emptyCanvas } from './disk/public';
import { NO_CANVAS } from './text';

export const structureSharing =
  (language: StructureLanguage, text: TextForm<StructureDocument>): Sharing =>
  kit =>
    kit.jsonForm<StructureDocument, StructureObject>({
      kind: language.kind,
      fileKind: language.fileKind,
      called: 'project structure',
      lines: STRUCTURE_LINES,
      isDocument: isStructureDocument,
      empty: emptyCanvas,
      sharedOf: (doc, before) => structureSharedOf(kit.ordersOf, doc, before),
      docOf: structureDocOf,
      rewrite: needsIds,
      wrong: NO_CANVAS,
      text,
    });
