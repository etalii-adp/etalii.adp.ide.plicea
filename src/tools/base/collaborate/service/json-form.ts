/* A kind whose file is JSON of its document, as a collaboration shares it (spec 102): a guest is welcomed with what
   identifies the document and its objects, each as its line, so that both hold the same ids and the same order, and a
   guest's page reads and writes the document as the JSON its file holds. What the objects are, and how the document is
   made of them, the kind says. Nothing here names a kind, reads a disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../../../core/disk/identity';
import type { SharedForm } from '../../../../core/storage/collaborate/forms';
import type { Lines, Shared, SharedObject } from '../../../../core/storage/collaborate/patch';

export interface JsonKind<D, O extends SharedObject> {
  kind: string;
  fileKind: string;
  called: string;
  lines: Lines<O>;
  /* whether a value is a document of the kind, and the document of a page that holds none */
  isDocument(value: unknown): value is D;
  empty(): D;
  sharedOf(doc: D, before?: Shared<O>): Shared<O>;
  docOf(shared: Shared<O>): D;
  /* whether a document is written once before it is shared, as one whose parts have no ids */
  rewrite?(doc: D): boolean;
  /* what a guest's page is told where the text it wrote is no document of the kind */
  wrong: string;
  companions?(doc: D): readonly string[];
}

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
    ...(kind.rewrite ? { rewrite: (doc: unknown) => !kind.isDocument(doc) || kind.rewrite!(doc) } : {}),
    ...(kind.companions ? { companions: (doc: unknown) => (kind.isDocument(doc) ? kind.companions!(doc) : []) } : {}),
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
        )
          return { error: unread };
        const objects: O[] = [];
        for (const line of read.objects) {
          const object = typeof line === 'string' ? kind.lines.objectOf(line) : undefined;
          if (!object) return { error: `A part of the ${kind.called} cannot be read.` };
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
    pageText: (_identity, shared) => JSON.stringify(kind.docOf(shared as Shared<O>), null, 2) + '\n',
    pageDoc: text => {
      try {
        const doc: unknown = JSON.parse(text);
        return kind.isDocument(doc) ? { doc } : { error: kind.wrong };
      } catch {
        return { error: unread };
      }
    },
  };
}
