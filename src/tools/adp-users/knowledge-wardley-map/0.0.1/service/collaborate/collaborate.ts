/* How a Wardley map is shared by a collaboration (spec 102): each component and each need an object of its own. A need
   names its components by what they are known by, and by their places again in the document, so that a component that
   one takes away while another draws a need leaves the needs of the others where they are. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { WardleyComponent, WardleyDocument } from '../../document';
import { nonEmpty, nth } from '../../../../../../core/platform/present';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

const keyOf = (one: WardleyComponent): string => nonEmpty(one.id) ?? one.name;
/* what each component is known by: the second of a name is told from the first */
function keysOf(components: readonly WardleyComponent[]): string[] {
  const seen = new Map<string, number>();
  return components.map(one => {
    const key = keyOf(one);
    const times = (seen.get(key) ?? 0) + 1;
    seen.set(key, times);
    return times === 1 ? key : `${key}#${times}`;
  });
}

const isDocument = (value: unknown): value is WardleyDocument => {
  const { components, needs } = (value ?? {}) as Partial<WardleyDocument>;
  return (
    Array.isArray(components) &&
    components.every(one => typeof (one as WardleyComponent | null)?.name === 'string') &&
    Array.isArray(needs) &&
    needs.every(Array.isArray)
  );
};

function partsOf(doc: WardleyDocument): DocumentPart[] {
  const keys = keysOf(doc.components);
  return [
    ...doc.components.map((value, at) => ({ list: 'components', key: nth(keys, at), value })),
    ...doc.needs.map(([from, to]) => {
      const value = [nth(keys, from), nth(keys, to)];
      return { list: 'needs', key: value.join(' > '), value };
    }),
  ];
}
function docOf(parts: readonly DocumentPart[]): WardleyDocument {
  const components = parts.filter(part => part.list === 'components');
  const places = new Map(components.map((part, at) => [part.key, at]));
  return {
    components: components.map(part => part.value as WardleyComponent),
    needs: parts.flatMap(part => {
      if (part.list !== 'needs') {
        return [];
      }
      const [from, to] = (part.value as string[]).map(key => places.get(key));
      return from === undefined || to === undefined ? [] : [[from, to] as [number, number]];
    }),
  };
}

export const form: Sharing = sharedWithNotes(kit =>
  kit.partsForm<WardleyDocument>({
    kind: 'knowledge-wardley-map',
    fileKind: 'adp/knowledge-wardley-map@0.0.1',
    called: 'Wardley map',
    isDocument,
    empty: () => ({ components: [], needs: [] }),
    partsOf,
    docOf,
  }),
);
