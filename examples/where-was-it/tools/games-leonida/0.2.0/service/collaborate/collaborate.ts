/* How a map is shared by a collaboration: every find, height, route and question is a part of its own, so that two
   people who are out exploring both keep what they put on the map. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from '../../disk/disk';
import { emptyDocument, isToolDocument, type ToolDocument } from '../../document';
import { whole } from '../../model/edits';

const LISTS = ['land', 'regions', 'heights', 'places', 'routes', 'questions'] as const;
/** The parts of a document. */
export const partsOf = (held: ToolDocument): DocumentPart[] => {
  const doc = whole(held);
  return [
    { list: '', key: 'wide', value: { wide: doc.wide, ...(doc.base ? { base: doc.base } : {}), ...(doc.origin ? { origin: doc.origin } : {}) } },
    ...LISTS.flatMap(list => doc[list].map(value => ({ list, key: value.id, value }))),
  ];
};
/** The document that some parts make. */
export function docOf(parts: readonly DocumentPart[]): ToolDocument {
  const doc = emptyDocument();
  for (const { list, value } of parts) {
    const into = LISTS.find(one => one === list);
    if (into) {
      (doc[into] as unknown[]).push(value);
    } else {
      Object.assign(doc, value);
    }
  }
  return doc;
}
export const form: Sharing = kit =>
  kit.partsForm<ToolDocument>({
    kind: 'gamesleonida',
    fileKind: 'adp/games-leonida@0.2.0',
    called: 'Leonida Scout',
    isDocument: isToolDocument,
    empty: emptyDocument,
    partsOf,
    docOf,
    text: disk.text,
  });
