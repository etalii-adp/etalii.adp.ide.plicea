/* A web page in the showcase's example data: what a page nobody wrote yet is made of, and a page of the examples as the
   project has it now. What its sections show is in tools-example.yaml beside this. */
import type { PageDocument, PageSection, SectionType } from '../../../../../client/tools/adp/web-page/tools-document';
import { slug } from '../../../../../storage/rules';
import type { ExampleAsk, ToolExample } from '../../../example';
import { starter } from '../disk/tools-starter';

/* what tools-example.yaml says. component names the item of the solution a section is, where it is one */
interface SectionData {
  name: string;
  component?: string;
  binding: string;
  refresh: string;
  html: string;
  parts?: Record<string, string>;
}
interface PagesData {
  otherwise: SectionType[];
  sections: Record<SectionType, SectionData>;
  unbound: { binding: string };
  library: { item: string; kind: string; more: string[]; from: string; own: { item: string; kind: string } };
}
type Ask = ExampleAsk<PagesData>;

/* the components a page can use: the ones of the library, and the project's own */
function library(ask: Ask): Pick<PageDocument, 'components' | 'from'> {
  const { library } = ask.data;
  const from = ask.named(library.item);
  const own = ask.named(library.own.item);
  const of = (under: { id: string } | undefined, kind: string): string[] =>
    under
      ? ask
          .childrenOf(under.id)
          .filter(item => item.kind === kind)
          .map(item => item.name)
      : [];
  return {
    components: [...of(from, library.kind), ...library.more, ...of(own, library.own.kind)],
    from: ask.fill(library.from, { ref: from?.ref ?? '' }),
  };
}

/* one section of a page nobody wrote yet, as page.html has it: an element with the id its line names it by, around
   what the section shows on that page */
function section(ask: Ask, type: SectionType, id: string): string {
  const said = ask.data.sections[type];
  const shows = ask.fill(ask.fill(said.html, said.parts ?? {}), { name: ask.item.name }, true);
  return `<section id="${id}">${shows}</section>`;
}

export const example: ToolExample<PagesData> = {
  unwritten(ask) {
    const sections = ask.data.otherwise.map((type): PageSection => {
      const said = ask.data.sections[type];
      /* a section that is a component of the project is called what that item is called now */
      const component = said.component ? ask.named(said.component) : undefined;
      /* its id is made of what its kind of section is called, which no other section of such a page is */
      const id = slug(said.name);
      return {
        id,
        type,
        name: component?.name ?? said.name,
        ...(component ? { component: component.id } : {}),
        html: section(ask, type, id),
        binding: said.binding,
        refresh: said.refresh,
      };
    });
    /* with the style sheet a new page starts with */
    return JSON.stringify({
      sections,
      ...library(ask),
      css: starter().css,
    } satisfies PageDocument);
  },
  now(text, ask) {
    const page = JSON.parse(text) as PageDocument;
    return JSON.stringify({
      sections: page.sections.map((one): PageSection => {
        if (!one.component) return one;
        /* a section that is a component of the project is called what that item is called now, and is a section
           like any other when that item is gone */
        const item = ask.byId(one.component);
        if (item) return { ...one, name: item.name };
        const { component: _gone, ...rest } = one;
        return { ...rest, name: one.type ? ask.data.sections[one.type].name : rest.name };
      }),
      ...library(ask),
      css: page.css,
    } satisfies PageDocument);
  },
};
