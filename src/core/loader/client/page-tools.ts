/* What a page has of the tools that can be taken away (etalii.adp spec 116, part I, FR-034): the tools of the user portal,
   as a source says they are, and those that come with Plicea at its version (ADMIN_TOOLS, BASE_TOOLS). A page takes them from their packages, served beside it (page-packages.ts), so that a tool
   whose package is not there is not on the page, without its code being built anew; the unit tests take them from the
   tools' folders (plicea:page-tools, scripts/tools.mjs). Before a source said which there are, the page has none.

   What the page knows of a tool before its code came is what the source says: the name and type of its kind, the
   language of its files, and which parts it has. Each part comes the first time the page needs it: the views when a
   kind is first asked for (shown.ts), the form on disk, what keeps it from reading a document and how its documents hold
   items when a document of its kind is first read, how its documents are shared when a collaboration starts, and what
   a link says once the source said there is a tool that says it. */
import type { ToolKind } from '../../platform/kind';
import type { DiskForm } from '../../platform/disk';
import type { InsideForm } from '../../platform/service/inside';
import type { ToolService } from '../../platform/service/statement';
import type { Language } from '../../platform/client/language';
import { ShownTools } from './shown';
import type { ToolClient } from '../../client/contract/statement';
import type { PagePart } from '../../client/contract/page-parts';
import { ignored } from '../../log';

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
  /* the version of it Plicea comes with, as its package says */
  readonly version?: string;
  /* the name and the type of its kind; a tool without a kind adds ways to the kinds of others */
  readonly kind?: Pick<ToolKind, 'name' | 'called'>;
  /* whether a tool with a kind adds ways to the kinds of others too */
  readonly adds?: boolean;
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
  /* what it adds to the page besides views of its items (client/part.ts) */
  readonly part?: () => Promise<PagePart | undefined>;
  /* the public faces it offers other tools, by the name they import them by (src/core/loader/loaded.ts, lendFaces) */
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
/* the ways a tool adds, each saying which tool adds it, so that it shows on the items that tool was added to */
export const addedBy = (tool: string, adds: NonNullable<ToolClient['adds']>): NonNullable<ToolClient['adds']> =>
  adds.map(added => ({ ...added, tool: typeOf(tool) }));

/* The tools of a page, loaded when a kind of theirs is first shown, with the tools that add ways to items. */
export class PageTools {
  /* the views, by the name of a kind, as they came */
  private readonly loads = new Map<string, () => Promise<ToolClient>>();
  private readonly adders: Array<() => Promise<ToolClient>> = [];
  readonly shown = new ShownTools([], this.loads, () => Promise.all(this.adders.map(load => load())));
  /* every kind, as a statement that says its kind's name and type alone */
  readonly kindsOnly: Array<{ kind: Pick<ToolKind, 'name' | 'called'> }> = [];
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
  /* what the tools add to the page besides views of their items, in the order the source said them, once they came
     (allReady) */
  readonly parts: PagePart[] = [];
  private readonly partsLater: Array<() => Promise<PagePart | undefined>> = [];
  /* the kinds a collaboration shares, by name, and how each is shared, by type, once it came, also as one list */
  readonly sharingKinds: string[] = [];
  readonly sharingOf: Record<string, Sharing | readonly Sharing[]> = {};
  readonly shared: Sharing[] = [];
  private readonly sharingLater = new Map<string, () => Promise<Sharing | readonly Sharing[] | undefined>>();
  private sharing: Promise<void> | undefined;
  /* by the type of a kind whose documents hold items of their own, what brings how they hold them */
  private readonly holding = new Map<string, () => Promise<InsideForm<unknown> | undefined>>();
  private readonly listeners: Array<() => void> = [];
  private said = false;
  /* the public faces of each tool Plicea comes with, and of the versions a project runs in their place, by tool */
  private readonly faces = new Map<string, FacesOf>();
  private placedFaces = new Map<string, FacesOf | undefined>();

  /* the tool of each kind, by the name of the kind, with the version of it Plicea comes with, and the versions a
     project runs in their place, by tool */
  private readonly toolOf = new Map<string, { tool: string; version?: string }>();
  private running: ReadonlyMap<string, string> = new Map();
  /* every tool Plicea comes with, and the tools of the kinds it does not come with, by the name of the kind */
  private readonly own = new Set<string>();
  private added: ReadonlyMap<string, string> = new Map();
  /* The version of the tool the page makes the documents of a kind with, by the name of the kind: the one the project
     runs in place of the one Plicea comes with, or that one. Nothing where no tool here has the kind, or its version
     is not known. */
  versionOf(kind: string): string | undefined {
    const of = this.toolOf.get(kind);
    return of ? (this.running.get(of.tool) ?? of.version) : this.running.get(this.addedOf(kind) ?? '');
  }
  /* the tool of a kind that Plicea does not come with, and the version of such a tool that runs */
  addedOf(kind: string): string | undefined {
    return this.toolOf.has(kind) ? undefined : this.added.get(kind);
  }
  addedVersion(tool: string): string | undefined {
    return this.comesWith(tool) ? undefined : this.running.get(tool);
  }
  /* whether Plicea comes with a tool */
  comesWith(tool: string): boolean {
    return this.own.has(tool);
  }
  /* takes in the versions a project runs in place of the ones Plicea comes with, by tool, and the tool of each of
     their kinds, by the name of the kind */
  runs(versions: ReadonlyMap<string, string>, kinds: ReadonlyMap<string, string> = new Map()): void {
    this.running = versions;
    this.added = kinds;
  }

  /* Takes in the tools a source says there are, once; what reads them is told (onSaid). */
  say(tools: readonly PageTool[]): void {
    if (this.said) {
      throw new Error('The tools of the page were said already');
    }
    this.said = true;
    if (tools.filter(one => one.linked).length > 1) {
      throw new Error('more than one tool says what a link is');
    }
    for (const one of tools) {
      this.own.add(one.tool);
      if (one.faces) {
        this.faces.set(one.tool, one.faces);
      }
      if (one.language) {
        this.languages.push(one.language);
      }
      if (one.linked) {
        const linked = one.linked;
        void this.shown
          .brought(async () => {
            const came = await linked();
            if (came) {
              this.linked.push(came);
            }
          })
          .catch(ignored('loader/page-tools'));
      }
      if (one.part) {
        const load = one.part;
        this.partsLater.push(async () => {
          const part = await load();
          return part && { ...part, tool: one.tool };
        });
      }
      if (one.kind && one.adds && one.client) {
        const client = one.client;
        /* what it adds alone: its views are those of its kind */
        this.adders.push(async () => {
          const { adds } = await client();
          const made: ToolClient = { adds: addedBy(one.tool, adds ?? []) };
          this.shown.adderOf.set(made, one.tool);
          return made;
        });
      }
      if (!one.kind) {
        if (one.client) {
          const client = one.client;
          this.adders.push(async () => {
            const came = await client();
            const made = came.adds ? { ...came, adds: addedBy(one.tool, came.adds) } : came;
            this.shown.adderOf.set(made, one.tool);
            return made;
          });
        }
        /* a tool without a kind may share what is no document of a kind, as collaborate shares the hierarchy */
        if (one.collaborate) {
          this.sharingLater.set(`#${one.tool}`, one.collaborate);
        }
        continue;
      }
      const { name, called } = one.kind;
      this.toolOf.set(name, { tool: one.tool, ...(one.version ? { version: one.version } : {}) });
      const type = typeOf(called);
      this.kindsOnly.push({ kind: { name, called } });
      if (one.unnamed) {
        if (this.unnamed) {
          throw new Error(`${this.unnamed} and ${type} both read unnamed files`);
        }
        this.unnamed = type;
      }
      if (one.client) {
        this.loads.set(name, one.client);
      }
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
      if (one.inside) {
        this.holding.set(type, one.inside);
      }
    }
    for (const listener of this.listeners) {
      listener();
    }
  }
  /* whether a source said which tools there are */
  get ready(): boolean {
    return this.said;
  }
  /* called once a source said which tools there are */
  onSaid(listener: () => void): void {
    this.listeners.push(listener);
  }

  /* The public face of a tool by the name another tool imports it by (src/core/loader/loaded.ts, lendFaces), from the version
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
    if (!missing.length) {
      return;
    }
    const came = await Promise.all(missing.map(async ([type, load]) => [type, await load()] as const));
    for (const [type, inside] of came) {
      if (inside) {
        this.insides[type] = inside;
      }
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  /* Brings every part of every tool but its views, which come when a kind is first asked for (shown.ts): the forms,
     what keeps each from reading a document, how documents hold items and are shared, and what the tools add to the
     page. A page awaits it as it starts for the tools Plicea comes with at its version (the administration portal's
     and the base's), which are never taken away; what reads the tools is told again once they are here. */
  async allReady(): Promise<void> {
    const later = [...this.later];
    const [came, parts] = await Promise.all([
      Promise.all(later.map(async ([type, [name, load]]) => [type, name, await load()] as const)),
      Promise.all(this.partsLater.splice(0).map(load => load())),
      this.sharingsReady(),
      this.insidesReady(),
    ]);
    for (const [type, name, { form, reads, inside }] of came) {
      if (form) {
        this.forms[type] = form;
      }
      if (inside) {
        this.insides[type] = inside;
      }
      if (reads) {
        this.reads[name] = reads;
      }
    }
    for (const part of parts) {
      if (part) {
        this.parts.push(part);
      }
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  /* Brings the views of every kind, as a page that shows the tools of its own portal alone does when it starts */
  async viewsReady(): Promise<void> {
    await this.shown.want(this.kindsOnly.map(one => one.kind.name));
  }

  /* Brings how every kind is shared, where it is not here yet: done once it is, nothing where it is here already.
     sharingOf and shared are filled in place, so that the set made of them has it at once. */
  sharingsReady(): Promise<void> | undefined {
    const missing = [...this.sharingLater].filter(([type]) => !(type in this.sharingOf));
    if (!missing.length) {
      return undefined;
    }
    this.sharing ??= Promise.all(
      missing.map(async ([type, load]) => {
        const form = await load();
        if (!form || type in this.sharingOf) {
          return;
        }
        this.sharingOf[type] = form;
        this.shared.push(...[form].flat());
      }),
    ).then(
      () => void (this.sharing = undefined),
      (error: unknown) => {
        this.sharing = undefined;
        throw error;
      },
    );
    return this.sharing;
  }
}

/* the tools of the user portal on this page */
export const PAGE_TOOLS = new PageTools();
/* those of the administration portal and of the base (with the IDE's), which come with Plicea at its version */
export const ADMIN_TOOLS = new PageTools();
export const BASE_TOOLS = new PageTools();
