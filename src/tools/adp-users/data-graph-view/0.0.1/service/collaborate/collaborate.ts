/* How a graph view is shared by a collaboration (spec 102): its query, its layout, and the place of each node that was
   moved, each an object of its own. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';
import type { GraphViewDocument } from '../../document';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

const isDocument = (value: unknown): value is GraphViewDocument =>
  typeof (value as Partial<GraphViewDocument> | null)?.query === 'string';

const partsOf = ({ query, layout, places }: GraphViewDocument): DocumentPart[] => [
  { list: '', key: 'query', value: query },
  ...(layout ? [{ list: '', key: 'layout', value: layout }] : []),
  ...Object.entries(places ?? {}).map(([key, value]) => ({ list: 'places', key, value })),
];
function docOf(parts: readonly DocumentPart[]): GraphViewDocument {
  const valueOf = (key: string): unknown => parts.find(part => !part.list && part.key === key)?.value;
  const query = valueOf('query');
  const layout = valueOf('layout') as GraphViewDocument['layout'];
  const places = parts.filter(part => part.list === 'places').map(part => [part.key, part.value]);
  return {
    query: typeof query === 'string' ? query : '',
    ...(layout ? { layout } : {}),
    ...(places.length ? { places: Object.fromEntries(places) as GraphViewDocument['places'] } : {}),
  };
}

export const form: Sharing = sharedWithNotes(kit =>
  kit.partsForm<GraphViewDocument>({
    kind: 'data-graph-view',
    fileKind: 'adp/data-graph-view@0.0.1',
    called: 'Graph view',
    isDocument,
    empty: file.empty,
    partsOf,
    docOf,
    text: file.text,
  }),
);
