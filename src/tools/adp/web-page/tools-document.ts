/* Designer of a web page: its sections as they will look. A page is kept as three files (project-format.md, section
   12), and this is what its tool is handed of them. */
import { slug } from '../../../storage/rules';

export type SectionType = 'nav' | 'hero' | 'cards' | 'map' | 'chart' | 'form' | 'table' | 'footer' | 'title' | 'drop';
export interface PageSection {
  /* the id of the section's element in page.html, where it has one: what its line in the page's .adp names it by */
  id?: string;
  /* its element, as page.html has it */
  html: string;
  /* what the section is called: what its line says, or else its id, or else its element */
  name: string;
  /* the kind of section, where its line says one */
  type?: SectionType;
  /* the item of the project the section is, by its id, where the component is one of the project's own */
  component?: string;
  /* what its data comes from, and how often; unbound marks a section that needs a binding and has none */
  binding: string;
  refresh: string;
  unbound?: boolean;
}
export interface PageDocument {
  sections: PageSection[];
  /* the components the toolbox offers, and where they come from */
  components: string[];
  from: string;
  /* the style sheet of the page: the text of page.css */
  css: string;
}

/* The id the element of a new section gets: made of what the section is called, and one no other section of the page
   has. The line of the section in the page's .adp names it by that id. */
/* Whether anything is known of a section beside its HTML: what a line of the page's .adp says of it. */
export const known = (section: {
  readonly type?: string;
  readonly component?: string;
  readonly binding: string;
  readonly refresh: string;
  readonly unbound?: boolean;
}): boolean => !!(section.type || section.component || section.binding || section.refresh || section.unbound);

export function sectionIdOf(name: string, page: { readonly sections: readonly { readonly id?: string }[] }): string {
  const taken = new Set(page.sections.map(section => section.id));
  const word = slug(name) || 'section';
  let id = word;
  for (let nth = 2; taken.has(id); nth++) id = `${word}-${nth}`;
  return id;
}
