/* Designer of a portal page: its sections as they will look */
export type SectionType = 'nav' | 'hero' | 'cards' | 'map' | 'chart' | 'form' | 'table' | 'footer' | 'title' | 'drop';
export interface PageSection {
  type: SectionType;
  /* what the section is called */
  name: string;
  /* the item of the project the section is, by its id, where the component is one of the project's own */
  component?: string;
  html: string;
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
}
