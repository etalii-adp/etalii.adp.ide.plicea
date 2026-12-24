/* A kind whose file is JSON of its document, or YAML of it (JsonKind.text), as a collaboration shares it (spec 102): a guest is welcomed with what
   identifies the document and its objects, each as its line, so that both hold the same ids and the same order, and a
   guest's page reads and writes the document as the text its file holds. What the objects are, and how the document is
   made of them, the kind says. Nothing here names a kind, reads a disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { JsonKind, SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
export type { JsonKind };
import type { Lines, Shared, SharedObject } from '../../../../ide/ide-collaboration/0.0.1/public';
import { present } from '../../../../../core/platform/present';

/* The shared form of a kind whose document is JSON, from what the kind says of it. */
export function jsonForm<D, O extends SharedObject>(kind: JsonKind<D, O>): SharedForm {
  const unread = `The ${kind.called} cannot be read.`;
  const documentOf = (doc: unknown): D => (kind.isDocument(doc) ? doc : kind.empty());
  return {
    kind: kind.kind,
    fileKind: kind.fileKind,
    called: kind.called,
    lines: kind.lines as unknown as Lines,
    sharedOf: (doc, before) => kind.sharedOf(documentOf(doc), before as Shared<O> | undefined),
    docOf: shared => kind.docOf(shared as Shared<O>),
    ...(kind.rewrite
      ? { rewrite: (doc: unknown) => !kind.isDocument(doc) || present(kind.rewrite, 'kind.rewrite')(doc) }
      : {}),
    ...(kind.companions
      ? { companions: (doc: unknown) => (kind.isDocument(doc) ? present(kind.companions, 'kind.companions')(doc) : []) }
      : {}),
    ...(kind.bytes
      ? { bytes: (doc: unknown) => (kind.isDocument(doc) ? present(kind.bytes, 'kind.bytes')(doc) : []) }
      : {}),
    welcomeText: (identity, shared) =>
      JSON.stringify({
        identity: { id: identity.id, name: identity.name, kind: identity.kind },
        objects: (shared as Shared<O>).objects.map(object => kind.lines.lineOf(object)),
      }),
    welcomed: text => {
      try {
        const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; objects?: unknown };
        const { id, name, kind: fileKind } = read.identity ?? {};
        if (
          typeof id !== 'string' ||
          typeof name !== 'string' ||
          typeof fileKind !== 'string' ||
          !Array.isArray(read.objects)
        ) {
          return { error: unread };
        }
        const objects: O[] = [];
        for (const line of read.objects) {
          const object = typeof line === 'string' ? kind.lines.objectOf(line) : undefined;
          if (!object) {
            return { error: `A part of the ${kind.called} cannot be read.` };
          }
          objects.push(object);
        }
        const shared = { objects };
        return {
          identity: { header: [], id, name, kind: fileKind },
          shared: kind.lines.settled ? kind.lines.settled(shared) : shared,
        };
      } catch {
        return { error: unread };
      }
    },
    pageText: (identity, shared) => {
      const doc = kind.docOf(shared as Shared<O>);
      return kind.text ? kind.text.shared(identity, doc) : JSON.stringify(doc, null, 2) + '\n';
    },
    pageDoc: text => {
      try {
        const doc: unknown = kind.text ? kind.text.read(text) : JSON.parse(text);
        return kind.isDocument(doc) ? { doc } : { error: kind.wrong };
      } catch {
        return { error: unread };
      }
    },
  };
}
