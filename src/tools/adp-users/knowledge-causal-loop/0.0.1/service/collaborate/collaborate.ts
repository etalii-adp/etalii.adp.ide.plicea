/* How a causal loop diagram is shared by a collaboration (spec 102): its variables, links and loops, each an object of
   its own (objects.ts). Nothing here reads a disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { SharedForm } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { objectsWithNotes } from '../../../../../../core/platform/service/notes/collaborate';
import { LOOPS_LINES, loopsDocOf, loopsNeedIds, loopsSharedOf } from './loops-shared-of';
import type { LoopsDocument, LoopsObject, LoopsShared } from './objects';
import { present } from '../../../../../../core/platform/present';
import { form as disk } from '../../disk/disk';

const isDocument = (value: unknown): value is LoopsDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as LoopsDocument).variables) &&
  Array.isArray((value as LoopsDocument).links) &&
  Array.isArray((value as LoopsDocument).loops);
const EMPTY: LoopsDocument = { variables: [], links: [], loops: [] };

/* what is shared of a diagram: its own objects and the notes on it */
const objects = objectsWithNotes<LoopsDocument, LoopsObject>({
  lines: LOOPS_LINES,
  sharedOf: loopsSharedOf,
  docOf: loopsDocOf,
  rewrite: loopsNeedIds,
});
const { lines } = objects;

/* A causal loop diagram's file is YAML of its document, which a guest's page reads as the host's does. A guest is
   welcomed with its objects, so that both hold the same ids and the same order of the variables. */
export const form: SharedForm = {
  kind: 'knowledge-causal-loop',
  fileKind: 'adp/knowledge-causal-loop@0.0.1',
  called: 'causal loop diagram',
  lines,
  sharedOf: (doc, before) => objects.sharedOf(isDocument(doc) ? doc : EMPTY, before as LoopsShared | undefined),
  docOf: shared => objects.docOf(shared as LoopsShared),
  rewrite: doc => !isDocument(doc) || !!objects.rewrite?.(doc),
  welcomeText: (identity, shared) =>
    JSON.stringify({
      identity: { id: identity.id, name: identity.name, kind: identity.kind },
      objects: (shared as LoopsShared).objects.map(lines.lineOf),
    }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; objects?: unknown };
      const { id, name, kind } = read.identity ?? {};
      if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof kind !== 'string' ||
        !Array.isArray(read.objects)
      ) {
        return { error: 'The causal loop diagram cannot be read.' };
      }
      const objects = [];
      for (const line of read.objects) {
        const object = typeof line === 'string' ? lines.objectOf(line) : undefined;
        if (!object) {
          return { error: 'A part of the causal loop diagram cannot be read.' };
        }
        objects.push(object);
      }
      return {
        identity: { header: [], id, name, kind },
        shared: present(lines.settled, 'lines.settled')({ objects }),
      };
    } catch {
      return { error: 'The causal loop diagram cannot be read.' };
    }
  },
  pageText: (identity, shared) => disk.text.shared(identity, objects.docOf(shared as LoopsShared)),
  pageDoc: text => {
    try {
      const doc: unknown = disk.text.read(text);
      return isDocument(doc) ? { doc } : { error: 'A causal loop diagram has variables, links and loops.' };
    } catch {
      return { error: 'The causal loop diagram cannot be read.' };
    }
  },
};
