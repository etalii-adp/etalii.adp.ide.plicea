/* How a writing system is shared by a collaboration: every sign, word, rule and text is a part of its own, and so is
   every box of a picture and every word of a new sentence, so that two people can read one wall together. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from '../../disk/disk';
import { emptyDocument, isToolDocument, type Mark, type Piece, type ToolDocument } from '../../document';
import { whole } from '../../model/edits';

const LISTS = ['signs', 'words', 'rules'] as const;
/** The parts of a document. */
export const partsOf = (held: ToolDocument): DocumentPart[] => {
  const { signs, words, rules, texts, ...head } = whole(held);
  const lists = { signs, words, rules };
  return [
    { list: '', key: 'head', value: head },
    ...LISTS.flatMap(list => lists[list].map(value => ({ list, key: value.id, value }))),
    ...texts.flatMap(({ marks, pieces, ...text }) => [
      { list: 'texts', key: text.id, value: { ...text, has: pieces ? 'pieces' : 'marks' } },
      ...(marks ?? []).map(value => ({ list: 'marks', key: value.id, value: { ...value, of: text.id } })),
      ...(pieces ?? []).map(value => ({ list: 'pieces', key: value.id, value: { ...value, of: text.id } })),
    ]),
  ];
};
/** The document that some parts make. */
export function docOf(parts: readonly DocumentPart[]): ToolDocument {
  const doc = emptyDocument();
  const held = (list: string): unknown[] => parts.filter(one => one.list === list).map(one => one.value);
  Object.assign(doc, ...held(''));
  for (const list of LISTS) {
    doc[list] = held(list) as never;
  }
  const own = <T extends object>(list: string, text: string): T[] =>
    (held(list) as (T & { of: string })[]).flatMap(({ of, ...one }) => (of === text ? [one as unknown as T] : []));
  doc.texts = (held('texts') as { id: string; name: string; has: string }[]).map(({ has, ...text }) => ({
    ...text,
    ...(has === 'pieces' ? { pieces: own<Piece>('pieces', text.id) } : { marks: own<Mark>('marks', text.id) }),
  }));
  return doc;
}
export const form: Sharing = kit =>
  kit.partsForm<ToolDocument>({
    kind: 'language-signs',
    fileKind: 'adp/language-signs@0.0.1',
    called: 'Sign by Sign',
    isDocument: isToolDocument,
    empty: emptyDocument,
    partsOf,
    docOf,
    text: disk.text,
  });
