/* The tools a page has, as their packages say (etalii.adp spec 116, part I, FR-034, page-tools.ts): the build puts the
   user portal's tools as packages beside the pages (tools/packages/, scripts/tool-index.mjs), and its index for the pages (page.js) says of
   each what a page knows of it before its code came. A page reads the index when it starts and loads a package's code
   for the pages (client.js), with its styles, the first time it needs a part of it, lending it first what it takes of
   the page (plicea:lent/client, scripts/tools.mjs). A tool whose package is taken out of the folder, and out of the index, is not
   on the page; nothing is built anew for it. */
import type { ToolShared } from '../../platform/kind';
import type { ToolService } from '../../platform/service/statement';
import { importsRefused, lendFor, lentNow } from '../loaded';
import type { LentImports } from '../package-said';
import type { Language } from '../../platform/client/language';
import type { PageTool, Reads } from './page-tools';
import type { ToolClient } from '../../client/contract/statement';
import type { PagePart } from '../../client/contract/page-parts';
import { repeated } from '../../platform/texts/repeated';

/* a language as the index writes it, its comment as the source and flags of its pattern */
export type LanguageSaid = Omit<Language, 'comment'> & { readonly comment: { source: string; flags: string } };
/* what the index says a page has of a tool before its code came (scripts/tool-index.mjs) */
export interface PageSaid {
  /* its code for the pages and its styles, beside its tool.json */
  readonly client: string;
  readonly style?: string;
  /* what its code for the pages takes of what the page lends */
  readonly imports?: LentImports;
  /* the parts it has */
  readonly views?: true;
  readonly adds?: true;
  readonly form?: true;
  readonly reads?: true;
  readonly shares?: true;
  readonly holds?: true;
  readonly links?: true;
  readonly part?: true;
  readonly unnamed?: true;
  readonly language?: LanguageSaid;
}
/* what the index says of each package that a page reads */
export interface PagePackageIndex {
  readonly tools: ReadonlyArray<{
    readonly tool: string;
    /* the version of it the package holds */
    readonly version?: string;
    /* the set it is of, as its folder under src/tools/ */
    readonly set?: string;
    readonly name?: string;
    readonly called?: string;
    readonly package: string;
    readonly page?: PageSaid;
  }>;
}
/* what a package's code for the pages holds (scripts/tool-package.mjs) */
interface PageSide {
  readonly tool?: ToolShared;
  readonly client?: ToolClient;
  readonly part?: PagePart;
  readonly service?: ToolService;
  readonly reads?: Reads;
  /* the public faces it offers other tools, by the name they import them by */
  readonly faces?: Readonly<Record<string, object>>;
}

/* a language as the code editor reads it */
export const languageOf = ({ comment, ...said }: LanguageSaid): Language => ({
  ...said,
  comment: new RegExp(comment.source, comment.flags),
});

/* Loads the styles of a package beside the sheet of the tools Plicea comes with, so that they come where that sheet
   is among the page's sheets: done once they are there, or could not be loaded. */
function styled(href: string, tool: string): Promise<void> {
  if (typeof document === 'undefined') {
    return Promise.resolve();
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.toolPackage = tool;
  const came = new Promise<void>(done => {
    link.onload = () => {
      done();
    };
    link.onerror = () => {
      done();
    };
  });
  const sheets = document.querySelectorAll('link[data-tool-package], link[href*="tools-views.css"]');
  const after = sheets[sheets.length - 1];
  if (after) {
    after.after(link);
  } else {
    document.head.append(link);
  }
  return came;
}

/* Says the tools of a folder of packages by its index (at, the address of the folder, ending in /). A package whose
   code takes what this page does not lend, such as the public face of a tool that is not here, is not loaded, and the
   Problems say why: what needs it of the tool is not there. */
export function packagedPageTools(
  at: string,
  index: PagePackageIndex,
  /* says in the Problems why a package is not run */
  failed: (message: string) => void = () => undefined,
): PageTool[] {
  return index.tools.flatMap(entry => {
    const page = entry.page;
    if (!page) {
      return [];
    }
    const base = new URL(entry.package, at).href;
    let coming: Promise<PageSide> | undefined;
    const side = (): Promise<PageSide> =>
      (coming ??= (async () => {
        await lendFor(page.imports);
        const refused = importsRefused(page.imports, lentNow());
        if (refused) {
          const message = `${entry.tool} is not run on this page: ${refused}`;
          failed(message);
          throw new Error(message);
        }
        const [made] = await Promise.all([
          repeated(() => import(/* @vite-ignore */ new URL(page.client, base).href) as Promise<PageSide>),
          page.style ? styled(new URL(page.style, base).href, entry.tool) : undefined,
        ]);
        return made;
      })().catch((error: unknown) => {
        /* asked for again the next time */
        coming = undefined;
        throw error;
      }));
    const part =
      <T>(of: (made: PageSide) => T | undefined) =>
      (): Promise<T | undefined> =>
        side().then(of);
    const client = async (): Promise<ToolClient> => {
      const made = await side();
      if (!made.client) {
        throw new Error(`${entry.tool} has no code for the pages`);
      }
      return made.client;
    };
    const kind = entry.name && entry.called ? { name: entry.name, called: entry.called } : undefined;
    const one: PageTool = {
      tool: entry.tool,
      ...(entry.version ? { version: entry.version } : {}),
      ...(kind ? { kind } : {}),
      ...(kind && page.adds ? { adds: true } : {}),
      ...(page.unnamed ? { unnamed: true } : {}),
      ...(page.language ? { language: languageOf(page.language) } : {}),
      ...(page.views || page.adds ? { client } : {}),
      ...(page.form ? { form: part(made => made.tool?.form) } : {}),
      ...(page.reads ? { reads: part(made => made.reads) } : {}),
      ...(page.shares ? { collaborate: part(made => made.service?.collaborate) } : {}),
      ...(page.holds ? { inside: part(made => made.service?.inside) } : {}),
      ...(page.links ? { linked: part(made => made.client?.linked) } : {}),
      ...(page.part ? { part: part(made => made.part) } : {}),
      faces: part(made => made.faces),
    };
    return [one];
  });
}
