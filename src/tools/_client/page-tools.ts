/* What a page has of the tools that can be taken away (etalii.adp spec 116, part I, FR-034): the tools of the user portal,
   as a source says they are. A page takes them from their packages, served beside it (page-packages.ts), so that a tool
   whose package is not there is not on the page, without its code being built anew; the unit tests take them from the
   tools' folders (tools-bundled.generated.ts). Before a source said which there are, the page has none.

   What the page knows of a tool before its code came is what the source says: the name and type of its kind, the
   language of its files, and which parts it has. Each part comes the first time the page needs it: the views when a
   kind is first asked for (shown.ts), the form on disk, what keeps it from reading a document and how its documents hold
   items when a document of its kind is first read, how its documents are shared when a collaboration starts, and what
   a link says once the source said there is a tool that says it. The gatherers of the set read what is here
   (src/tools/adp-users/_client/tools-*.generated.ts). */
import type { ToolKind } from '../kind';
import type { DiskForm } from '../disk';
import type { InsideForm } from '../_service/inside';
import type { ToolService } from '../_service/statement';
import type { Language } from './language';
import { ShownTools } from './shown';
import type { ToolClient } from './statement';

/* how a tool's documents are shared (spec 102) */
type Sharing = Exclude<NonNullable<ToolService['collaborate']>, readonly unknown[]>;
/* what keeps a tool from reading a document */
export type Reads = (document: unknown) => string | undefined;
/* what a link says of itself */
export type Linked = NonNullable<ToolClient['linked']>;

/* a tool as a source says it: what the page knows of it before its code came, and what brings each part it has */
export interface PageTool {
  /* the name of its folder */
  readonly tool: string;
  /* the name and the type of its kind; a tool without a kind adds ways to the kinds of others */
  readonly kind?: Pick<ToolKind, 'name' | 'called'>;
  /* whether it reads a file that names no kind */
  readonly unnamed?: boolean;
  /* the language its files are highlighted as */
  readonly language?: Language;
  /* what brings each part it has */
  readonly client?: () => Promise<ToolClient>;
  readonly form?: () => Promise<DiskForm<unknown> | undefined>;
  readonly reads?: () => Promise<Reads | undefined>;
  readonly collaborate?: () => Promise<Sharing | readonly Sharing[] | undefined>;
  readonly inside?: () => Promise<InsideForm<unknown> | undefined>;
  readonly linked?: () => Promise<Linked | undefined>;
  /* the public faces it offers other tools, by the name they import them by (src/tools/loaded.ts, lendFaces) */
  readonly faces?: () => Promise<Readonly<Record<string, object>> | undefined>;
}
/* what brings the public faces of a tool */
export type FacesOf = () => Promise<Readonly<Record<string, object>> | undefined>;

/* what a tool brings when a document of its kind is first read */
export interface Later {
  readonly form?: DiskForm<unknown>;
  readonly reads?: Reads;
  readonly inside?: InsideForm<unknown>;
}

const typeOf = (called: string): string => `adp/${called}`;

export class PageTools {
  /* the views, by the name of a kind, as they came */
  private readonly loads = new Map<string, () => Promise<ToolClient>>();
  private readonly adders: (() => Promise<ToolClient>)[] = [];
  readonly shown = new ShownTools([], this.loads, () => Promise.all(this.adders.map(load => load())));
  /* every kind, as a statement that says its kind's name and type alone */
  readonly kindsOnly: { kind: Pick<ToolKind, 'name' | 'called'> }[] = [];
  /* the forms, what keeps each from reading a document and how documents hold items, filled as they come */
  readonly forms: Record<string, DiskForm<unknown>> = {};
  readonly reads: Record<string, Reads> = {};
  readonly insides: Record<string, InsideForm<unknown>> = {};
  /* by the type of a kind, what brings them */
  readonly later = new Map<string, readonly [name: string, load: () => Promise<Later>]>();
  /* the type of the kind a file that names none is read as */
  unnamed: string | undefined;
  readonly languages: Language[] = [];
  /* what a link says of itself, once it came */
  readonly linked: Linked[] = [];
  /* the kinds a collaboration shares, by name, and how each is shared, by type, once it came, also as one list */
  readonly sharingKinds: string[] = [];
  readonly sharingOf: Record<string, Sharing | readonly Sharing[]> = {};
  readonly shared: Sharing[] = [];
  private readonly sharingLater = new Map<string, () => Promise<Sharing | readonly Sharing[] | undefined>>();
  private sharing: Promise<void> | undefined;
  /* by the type of a kind whose documents hold items of their own, what brings how they hold them */
  private readonly holding = new Map<string, () => Promise<InsideForm<unknown> | undefined>>();
  private readonly listeners: (() => void)[] = [];
  private said = false;
  /* the public faces of each tool Plicea comes with, and of the versions a project runs in their place, by tool */
  private readonly faces = new Map<string, FacesOf>();
  private placedFaces = new Map<string, FacesOf | undefined>();

  /* Takes in the tools a source says there are, once; what reads them is told (onSaid). */
  say(tools: readonly PageTool[]): void {
    if (this.said) throw new Error('The tools of the page were said already');
    this.said = true;
    if (tools.filter(one => one.linked).length > 1) throw new Error('more than one tool says what a link is');
    for (const one of tools) {
      if (one.faces) this.faces.set(one.tool, one.faces);
      if (one.language) this.languages.push(one.language);
      if (one.linked) {
        const linked = one.linked;
        void this.shown
          .brought(async () => {
            const came = await linked();
            if (came) this.linked.push(came);
          })
          .catch(() => undefined);
      }
      if (!one.kind) {
        if (one.client) this.adders.push(one.client);
        continue;
      }
      const { name, called } = one.kind;
      const type = typeOf(called);
      this.kindsOnly.push({ kind: { name, called } });
      if (one.unnamed) {
        if (this.unnamed) throw new Error(`${this.unnamed} and ${type} both read unnamed files`);
        this.unnamed = type;
      }
      if (one.client) this.loads.set(name, one.client);
      const { form, reads, inside } = one;
      this.later.set(type, [
        name,
        async () => {
          const [came, read, holds] = await Promise.all([form?.(), reads?.(), inside?.()]);
          return {
            ...(came ? { form: came } : {}),
            ...(read ? { reads: read } : {}),
            ...(holds ? { inside: holds } : {}),
          };
        },
      ]);
      if (one.collaborate) {
        this.sharingKinds.push(name);
        this.sharingLater.set(type, one.collaborate);
      }
      if (one.inside) this.holding.set(type, one.inside);
    }
    for (const listener of this.listeners) listener();
  }
  /* whether a source said which tools there are */
  get ready(): boolean {
    return this.said;
  }
  /* called once a source said which tools there are */
  onSaid(listener: () => void): void {
    this.listeners.push(listener);
  }

  /* The public face of a tool by the name another tool imports it by (src/tools/loaded.ts, lendFaces), from the version
     of that tool that runs on the page: the one a project runs in place of the one Plicea comes with, or that one.
     Nothing where the tool is not here. */
  faceOf(owner: string, name: string): Promise<object | undefined> | undefined {
    const faces = this.placedFaces.has(owner) ? this.placedFaces.get(owner) : this.faces.get(owner);
    return faces?.().then(all => all?.[name]);
  }
  /* takes in what brings the faces of the versions a project runs, by tool; undefined where a tool runs no code here */
  placeFaces(placed: ReadonlyMap<string, FacesOf | undefined>): void {
    this.placedFaces = new Map(placed);
  }

  /* Brings how the documents of every kind that holds items of its own hold them: the hierarchy a page reads is made
     of them, so a page that opens a project awaits them as it starts. What reads the tools is told again once they
     are here. */
  async insidesReady(): Promise<void> {
    const missing = [...this.holding].filter(([type]) => !(type in this.insides));
    if (!missing.length) return;
    const came = await Promise.all(missing.map(async ([type, load]) => [type, await load()] as const));
    for (const [type, inside] of came) if (inside) this.insides[type] = inside;
    for (const listener of this.listeners) listener();
  }

  /* Brings how every kind is shared, where it is not here yet: done once it is, nothing where it is here already.
     sharingOf and shared are filled in place, so that the set made of them has it at once. */
  sharingsReady(): Promise<void> | undefined {
    const missing = [...this.sharingLater].filter(([type]) => !(type in this.sharingOf));
    if (!missing.length) return undefined;
    this.sharing ??= Promise.all(
      missing.map(async ([type, load]) => {
        const form = await load();
        if (!form || type in this.sharingOf) return;
        this.sharingOf[type] = form;
        this.shared.push(...[form].flat());
      }),
    ).then(
      () => void (this.sharing = undefined),
      error => {
        this.sharing = undefined;
        throw error;
      },
    );
    return this.sharing;
  }
}

/* the tools of the user portal on this page */
export const PAGE_TOOLS = new PageTools();
