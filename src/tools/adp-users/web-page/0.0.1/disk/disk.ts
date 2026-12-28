/* A web page as its three files (project-format.md, section 12): the page its tool is handed, made of the sections
   of `page.html`, the lines of `sections` in its `.adp` with `components` and `from`, and the text of `page.css`; the
   lines written back from a page; and `page.html` written in its one form. A section is named by the `id` of its
   element, never by its place, so a section that is moved keeps its line.

   Nothing here reads a disk, and nothing here reads HTML: `page-html.ts` finds the sections of a `page.html`, and what
   is written is the joining of lines. The page is the document its tool has (document.ts of the page tool). */
import type { PageDocument, PageSection } from '../document';
import type { SectionLine, Settings } from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { FolderForm } from '../../../../../core/platform/disk';
import { nonEmpty } from '../../../../../core/platform/present';

/* a section as `page.html` has it: the `id` of its element where it has one, the element's name, the element as the
   source has it, and the line of the file it starts on */
export interface HtmlSection {
  id?: string;
  tag: string;
  html: string;
  line: number;
}
/* the sections of a page, for what only reads them */
interface Sections {
  readonly sections: ReadonlyArray<Readonly<PageSection>>;
}
export const PAGE_HTML = 'page.html';
export const PAGE_CSS = 'page.css';

/* what a section is called when no line says: its id, or else its element */
const unnamed = (id: string | undefined, tag: string): string => nonEmpty(id) ?? `<${tag}>`;
/* the name of the element a section is, from its source */
const tagOf = (html: string): string => /^<([A-Za-z][^\s/>]*)/.exec(html)?.[1]?.toLowerCase() ?? 'section';

/* The page of a folder, from what its `.adp` says, the sections of its `page.html` and the text of its `page.css`; or
   what is wrong between the two files: a line that names a section `page.html` does not hold. */
export function pageOf(
  folder: string,
  adp: Pick<Settings, 'from' | 'components' | 'sections'>,
  html: readonly HtmlSection[],
  css: string,
): { page: PageDocument } | { error: string } {
  const lines = new Map((adp.sections ?? []).map(line => [line.id, line]));
  const held = new Set(html.map(section => section.id));
  for (const id of lines.keys()) {
    if (!held.has(id)) {
      return { error: `${folder}/.adp names the section "${id}", which ${folder}/${PAGE_HTML} does not hold.` };
    }
  }
  const sections = html.map((read): PageSection => {
    const line = read.id === undefined ? undefined : lines.get(read.id);
    const section: PageSection = {
      html: read.html,
      name: line?.name ?? unnamed(read.id, read.tag),
      binding: line?.binding ?? '',
      refresh: line?.refresh ?? '',
    };
    if (read.id !== undefined) {
      section.id = read.id;
    }
    if (line?.type) {
      section.type = line.type;
    }
    if (line?.component) {
      section.component = line.component;
    }
    if (line?.unbound) {
      section.unbound = true;
    }
    return section;
  });
  return { page: { sections, components: adp.components ?? [], from: adp.from ?? '', css } };
}

/* The lines of `sections` a page is written with, in the order of the page. A section nothing is known of beside its
   HTML has no line, and a section without an `id` cannot have one. */
export function sectionLinesOf(page: Sections): SectionLine[] {
  const lines: SectionLine[] = [];
  for (const section of page.sections) {
    if (!section.id) {
      continue;
    }
    const line: SectionLine = { id: section.id, name: section.name };
    if (section.type) {
      line.type = section.type;
    }
    if (section.component) {
      line.component = section.component;
    }
    if (section.binding) {
      line.binding = section.binding;
    }
    if (section.refresh) {
      line.refresh = section.refresh;
    }
    if (section.unbound) {
      line.unbound = true;
    }
    if (Object.keys(line).length > 2 || section.name !== unnamed(section.id, tagOf(section.html))) {
      lines.push(line);
    }
  }
  return lines;
}

const asText = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* The text of `page.html`, in the one form a program writes it in: the head with the page's name as its title, and
   every section whole on one line, so that git merges two people's sections line by line. A line end inside a section
   is written as the space a browser shows it as. */
export function writePageHtml(name: string, page: Sections): string {
  return (
    [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${asText(name)}</title>`,
      `<link rel="stylesheet" href="${PAGE_CSS}">`,
      '</head>',
      '<body>',
      ...page.sections.map(section => section.html.replace(/(?<!\s)\s*[\r\n]\s*/g, ' ').trim()),
      '</body>',
      '</html>',
    ].join('\n') + '\n'
  );
}

/* A web page as a folder form (src/core/platform/disk.ts): its page.html and page.css written from the page, and the
   keys of its .adp. */
export const folder: FolderForm<PageDocument> = {
  files: [PAGE_HTML, PAGE_CSS],
  write: (name, page) => ({ [PAGE_HTML]: writePageHtml(name, page), [PAGE_CSS]: page.css }),
  settings: page => ({ from: page.from, components: page.components, sections: sectionLinesOf(page) }),
};
