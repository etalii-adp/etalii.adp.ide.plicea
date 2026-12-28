/* The tools a page shows, of a set whose tools are loaded when they are first needed (etalii.adp spec 116, part I,
   FR-036): the page knows only the names and types of their kinds (page-tools.ts), and the code of a tool's
   views comes from its package the first time the page asks for a kind of it, or opens a project that holds one.
   What asks of a kind that is not here yet is answered as if it had no tool, and the page is drawn again once it is
   here. A version of a tool a project runs (tools-loaded.ts) is shown in place of the one Plicea comes with. */
import type { ToolClient } from '../../client/contract/statement';

/* how many tools' code is on its way; while any is, the page's root says so (data-tools-coming), which is how a test
   knows that what it sees is drawn again once they are here */
let comingNow = 0;
function toolsComing(by: number): void {
  comingNow += by;
  if (typeof document !== 'undefined') {
    document.documentElement.toggleAttribute('data-tools-coming', comingNow > 0);
  }
}

/* The tools the project that is open runs none of, by their folders (layers.proto, tools_off): what a tool without a
   kind of them adds to the kinds of others is not shown. */
let toolsOff: ReadonlySet<string> = new Set();
/* takes in the tools that are off now; answers whether that changed anything */
export function switchToolsOff(tools: ReadonlySet<string>): boolean {
  const same = tools.size === toolsOff.size && [...tools].every(tool => toolsOff.has(tool));
  toolsOff = tools;
  return !same;
}
/* whether the project that is open runs none of a tool, by its folder */
export const toolSwitchedOff = (tool: string): boolean => toolsOff.has(tool);

/* Which tool each kind is shown with now, among the tools Plicea comes with and those that were loaded. */
export class ShownTools {
  /* what the page reads: by the name of a kind, the tool it is shown with now */
  readonly shown = new Map<string, ToolClient>();
  /* the tools Plicea comes with that are here, and those that are on their way */
  private readonly bundled = new Map<string, ToolClient>();
  private readonly coming = new Map<string, Promise<void>>();
  /* the versions a project runs in place of the tools Plicea comes with, by kind; undefined where it shows nothing */
  private placed = new Map<string, ToolClient | undefined>();
  private readonly listeners: Array<() => void> = [];
  /* the tools without a kind, which add ways to the kinds of others, as far as they came: filled in place */
  readonly adding: ToolClient[] = [];
  /* the folder of each tool without a kind, as it came */
  readonly adderOf = new WeakMap<ToolClient, string>();
  private addersComing: Promise<void> | undefined;

  /* by kind, what brings the code of each other tool */
  private readonly loads: ReadonlyMap<string, () => Promise<ToolClient>>;
  /* what brings the tools without a kind, which come with the first tool that is asked for */
  private readonly adders?: (() => Promise<readonly ToolClient[]>) | undefined;

  constructor(
    /* the tools that are always here: those every page needs before any kind is asked for */
    always: Iterable<readonly [string, ToolClient]>,
    loads: ReadonlyMap<string, () => Promise<ToolClient>>,
    adders?: () => Promise<readonly ToolClient[]>,
  ) {
    this.loads = loads;
    this.adders = adders;

    for (const [kind, tool] of always) {
      this.bundled.set(kind, tool);
      this.shown.set(kind, tool);
    }
  }

  /* the tool a kind is shown with, where it is here; asking for one that is not brings it */
  of(kind: string): ToolClient | undefined {
    const tool = this.shown.get(kind);
    if (!tool && !this.placed.has(kind)) {
      void this.want([kind]);
    }
    return tool;
  }
  /* whether a kind has a tool here, or will have one once it is asked for */
  has(kind: string): boolean {
    return this.shown.has(kind) || (!this.placed.has(kind) && this.loads.has(kind));
  }
  /* whether a kind is drawn by the page itself, with no tool of its own to bring, as a group or an area is */
  ownless(kind: string): boolean {
    return !this.shown.has(kind) && !this.bundled.has(kind) && !this.placed.has(kind) && !this.loads.has(kind);
  }
  /* the versions of tools without a kind a project runs in place of those Plicea comes with, by their folders */
  private placedAdders: ReadonlyMap<string, ToolClient> = new Map();
  /* The tools without a kind that came, each in the version the project runs, but those it runs none of. */
  addingNow(): ToolClient[] {
    const own = this.adding.filter(tool => {
      const folder = this.adderOf.get(tool) ?? '';
      return !toolsOff.has(folder) && !this.placedAdders.has(folder);
    });
    return [...own, ...[...this.placedAdders].filter(([folder]) => !toolsOff.has(folder)).map(([, tool]) => tool)];
  }
  /* The tools without a kind a project runs none of, as far as they came: those that are switched off, and those that do
     not run where Plicea does. */
  addingOff(): ToolClient[] {
    return this.adding.filter(tool => toolsOff.has(this.adderOf.get(tool) ?? ''));
  }
  /* Shows the versions of tools without a kind a project runs in place of those Plicea comes with, by their folders. */
  placeAdders(versions: ReadonlyMap<string, ToolClient>): void {
    this.placedAdders = new Map(versions);
    for (const [folder, tool] of versions) {
      this.adderOf.set(tool, folder);
    }
  }
  /* the tools that are here */
  here(): IterableIterator<ToolClient> {
    return this.shown.values();
  }

  /* Brings the tools of kinds, those that are not here yet, and answers once they are: whether any came. */
  async want(kinds: Iterable<string>): Promise<boolean> {
    const asked = [...new Set(kinds)];
    /* those without a kind come with the first item of any kind but those that are always here, also of one the page
       draws itself: a project of nothing but its root can have a tool added to it */
    const adding = asked.some(kind => this.loads.has(kind) || this.ownless(kind)) ? this.addersHere() : undefined;
    const waiting = asked.flatMap(kind => {
      if (this.bundled.has(kind)) {
        return [];
      }
      const load = this.loads.get(kind);
      if (!load) {
        return [];
      }
      let going = this.coming.get(kind);
      if (!going) {
        toolsComing(1);
        going = load()
          .then(
            tool => {
              this.bundled.set(kind, tool);
              if (!this.placed.has(kind)) {
                this.shown.set(kind, tool);
                for (const listener of this.listeners) {
                  listener();
                }
              }
            },
            () => {
              /* a chunk that could not be loaded is asked for again the next time */
              this.coming.delete(kind);
            },
          )
          .finally(() => {
            toolsComing(-1);
          });
        this.coming.set(kind, going);
      }
      return [going];
    });
    if (adding) {
      waiting.push(adding);
    }
    if (!waiting.length) {
      return false;
    }
    await Promise.all(waiting);
    return true;
  }
  /* Brings the tools without a kind, once: done once they are here, nothing where they are or there are none. */
  private addersHere(): Promise<void> | undefined {
    if (!this.adders || this.adding.length) {
      return undefined;
    }
    const adders = this.adders;
    this.addersComing ??= this.brought(async () => void this.adding.push(...(await adders()))).catch(
      () => void (this.addersComing = undefined),
    );
    return this.addersComing;
  }
  /* Brings what the page shows of the tools beside their views, such as the languages of their files: while it is on
     its way the page says so, and once it came, what shows is drawn again. */
  async brought<T>(load: () => Promise<T>): Promise<T> {
    toolsComing(1);
    try {
      const came = await load();
      for (const listener of this.listeners) {
        listener();
      }
      return came;
    } finally {
      toolsComing(-1);
    }
  }
  /* called each time a tool came after it was asked for, so that what shows is drawn again */
  onArrived(listener: () => void): void {
    this.listeners.push(listener);
  }

  /* Shows the versions a project runs in place of the tools Plicea comes with, by kind, and the tools it came with for
     every other kind. */
  place(versions: ReadonlyMap<string, ToolClient | undefined>): void {
    this.placed = new Map(versions);
    this.shown.clear();
    for (const [kind, tool] of this.bundled) {
      if (!this.placed.has(kind)) {
        this.shown.set(kind, tool);
      }
    }
    for (const [kind, tool] of this.placed) {
      if (tool) {
        this.shown.set(kind, tool);
      }
    }
  }
}
