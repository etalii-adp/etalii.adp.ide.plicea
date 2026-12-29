/* How a web page is shared by a collaboration (spec 102): each section, the style sheet, and what the page takes its
   components from, each an object of its own. A section is known by the id of its element, and one without an id by what
   it is. The host's page holds the page as its files make it, and writes it to each of them. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { PageDocument, PageSection } from '../../document';

const isDocument = (value: unknown): value is PageDocument => {
  const { sections, css } = (value ?? {}) as Partial<PageDocument>;
  return (
    Array.isArray(sections) &&
    sections.every(one => typeof (one as PageSection | null)?.html === 'string') &&
    typeof css === 'string'
  );
};

const partsOf = ({ sections, css, components, from }: PageDocument): DocumentPart[] => [
  { list: '', key: 'css', value: css },
  { list: '', key: 'components', value: { components, from } },
  ...sections.map(value => ({ list: 'sections', key: value.id ?? value.html, value })),
];
function docOf(parts: readonly DocumentPart[]): PageDocument {
  const valueOf = (key: string): unknown => parts.find(part => !part.list && part.key === key)?.value;
  const css = valueOf('css');
  const { components, from } = (valueOf('components') ?? {}) as Partial<Pick<PageDocument, 'components' | 'from'>>;
  return {
    sections: parts.filter(part => part.list === 'sections').map(part => part.value as PageSection),
    components: components ?? [],
    from: from ?? '',
    css: typeof css === 'string' ? css : '',
  };
}

export const form: Sharing = kit =>
  kit.partsForm<PageDocument>({
    kind: 'web-page',
    fileKind: 'adp/web-page@0.0.1',
    called: 'Web page',
    isDocument,
    empty: () => ({ sections: [], components: [], from: '', css: '' }),
    partsOf,
    docOf,
  });
