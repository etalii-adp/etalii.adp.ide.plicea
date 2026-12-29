/* How a graph query is shared by a collaboration (spec 102): its text, and how what it finds shows, each an object of its
   own. Two who type in the text at once both keep what they typed. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { GraphQueryDocument } from '../../document';

const isDocument = (value: unknown): value is GraphQueryDocument =>
  typeof (value as Partial<GraphQueryDocument> | null)?.text === 'string';

const partsOf = ({ text, shows }: GraphQueryDocument): DocumentPart[] => [
  { list: '', key: 'text', value: text },
  ...(shows ? [{ list: '', key: 'shows', value: shows }] : []),
];
function docOf(parts: readonly DocumentPart[]): GraphQueryDocument {
  const valueOf = (key: string): unknown => parts.find(part => part.key === key)?.value;
  const text = valueOf('text');
  const shows = valueOf('shows');
  return {
    ...(shows === 'table' || shows === 'graph' ? { shows } : {}),
    text: typeof text === 'string' ? text : '',
  };
}

export const form: Sharing = kit =>
  kit.partsForm<GraphQueryDocument>({
    kind: 'data-graph-query',
    fileKind: 'adp/data-graph-query@0.0.1',
    called: 'Graph query',
    isDocument,
    empty: () => ({ text: '' }),
    partsOf,
    docOf,
  });
