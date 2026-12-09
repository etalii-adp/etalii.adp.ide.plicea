/* The storage of the pages. Everything a page shows that is data comes from here, and everything it changes goes
   through here: a page asks a store, and the store asks the backend the visit uses. A page never reaches a backend, the
   messages of the contract, or the browser's own storage.

  connect()            picks the backend and gives the stores every page can use: catalogue, identity, projects
  storage.open(id)     opens a project and gives its stores: solution, levels, content, git, status, workbench, history, agent
  visit, personal      what this browser keeps by itself, in local.ts */
import { ignored } from '../log';
import { methodName, type Backend, type BackendState } from './backend';
import { backendFor, BACKENDS, DEFAULT_BACKEND, type BackendName } from '../service/backends';
import { Git } from './gen/adp/storage/v1/git_pb';
import { History } from './gen/adp/storage/v1/history_pb';
import { Link } from './link';
import { visit } from './local';
import { AdminStore } from './stores/admin';
import { AgentStore } from './stores/agent';
import { CatalogueStore } from './stores/catalogue';
import { ContentStore } from './stores/content';
import { GitStore } from './stores/git';
import { HistoryStore } from './stores/history';
import { IdentityStore } from './stores/identity';
import { LayersStore } from './stores/layers';
import { LevelsStore } from './stores/levels';
import { ProjectsStore } from './stores/projects';
import { SolutionStore } from './stores/solution';
import { StatusStore } from './stores/status';
import { WorkbenchStore } from './stores/workbench';
import type { Done, ProjectInfo } from './views';

export { Refused, Unreachable } from './backend';
export type { BackendState } from './backend';
export { copied, lastLayout, looks, personal, updateLater, visit } from './local';
export type { Copied } from './local';
/* the call a refusal names where it offers "Push": the page shows what goes out before it pushes */
export const PUSH_ACTION = methodName(Git.method.push);
export { CHANGES, FILES_AT_ONCE, IN_THE_WAY, REJECTED } from './changes';
export { pictureType } from './pictures';
export { mergedText } from './collaborate/text';
export type * from './documents';
export type * from './views';
export type { Icons } from './stores/catalogue';
export type { Added, Query, Removed } from './stores/solution';
export type { NoteAdded } from './stores/levels';
export type { LayerValues, StoredLayer } from './stores/layers';
export type { GitInfo } from './stores/admin';

/* the stores of one open project */
export class ProjectStorage {
  readonly solution: SolutionStore;
  readonly levels: LevelsStore;
  readonly content: ContentStore;
  readonly git: GitStore;
  readonly status: StatusStore;
  readonly workbench: WorkbenchStore;
  readonly history: HistoryStore;
  readonly agent: AgentStore;
  /* the levels of the settings of the Settings dialog that the storage keeps */
  readonly layers: LayersStore;
  private again: Promise<void> | null = null;

  constructor(
    private readonly link: Link,
    readonly info: ProjectInfo,
    catalogue: CatalogueStore,
  ) {
    const id = info.id;
    this.solution = new SolutionStore(link, id, () => this.resync());
    this.levels = new LevelsStore(link, id, this.solution);
    this.git = new GitStore(link, id, this.solution);
    this.status = new StatusStore(link, id, this.solution);
    this.content = new ContentStore(link, id, this.solution, catalogue);
    this.workbench = new WorkbenchStore(link, id);
    this.history = new HistoryStore(link, id);
    this.agent = new AgentStore(link, id, this.solution);
    this.layers = new LayersStore(link, id);
  }

  /* Reads everything of the project: the hierarchy first, because the others say things about its items. The items
     they name are read by the end, wherever they are in the hierarchy; a page that reads more beside them says that
     it waits for them itself (settled). */
  async load(settle = true): Promise<void> {
    /* what the window kept is read beside the hierarchy: it names items wherever they are, and the levels it had open */
    const kept = this.workbench.load();
    kept.catch(ignored('storage/index'));
    const hierarchy = this.solution.load();
    /* the documents the hierarchy shows are those of items found in it: they are asked for beside it */
    const content = this.content.load();
    content.catch(ignored('storage/index'));
    await hierarchy;
    await Promise.all([
      this.levels.load(),
      this.git.load(),
      this.status.load(),
      content,
      kept.then(() => this.solution.restore(this.workbench.named(), this.workbench.state.expandedIds, this.workbench)),
      this.history.load(),
      this.agent.load(),
      /* a storage that keeps no levels of the settings leaves the defaults and the person's own in place */
      this.layers.load().catch(ignored('storage/index')),
    ]);
    if (settle) await this.link.idle();
  }
  /* once the items the stores name are read */
  settled(): Promise<void> {
    return this.link.idle();
  }

  /* what a refusal offers to do instead, by the name of its call; null where the page has nothing for it */
  action(method: string): (() => Promise<Done>) | null {
    if (method === methodName(Git.method.fetch)) return () => this.git.fetch();
    if (method === methodName(History.method.undo)) return () => this.history.undo();
    return null;
  }

  /* a change was missed: everything but the window's own state is read again, and the page is told */
  private resync(): void {
    this.again ??= Promise.resolve().then(async () => {
      try {
        await this.solution.load();
        await Promise.all([
          this.levels.load(),
          this.git.load(),
          this.status.load(),
          this.content.load(),
          this.history.load(),
          this.agent.load(),
          this.layers.load().catch(ignored('storage/index')),
        ]);
      } catch {
        /* the storage is away: it is read again when it is back */
      } finally {
        this.again = null;
        this.link.tell();
      }
    });
  }
}

export class Storage {
  readonly catalogue: CatalogueStore;
  readonly identity: IdentityStore;
  readonly projects: ProjectsStore;
  /* what the administration portal has and no project has (spec 101) */
  readonly admin: AdminStore;
  private readonly link: Link;

  constructor(backend: Backend) {
    this.link = new Link(backend);
    this.catalogue = new CatalogueStore(this.link);
    this.identity = new IdentityStore(this.link);
    this.projects = new ProjectsStore(this.link);
    this.admin = new AdminStore(this.link);
  }

  /* opens a project and reads all of it; refused with the reason when it cannot be opened */
  async open(projectId: string, settle = true): Promise<ProjectStorage> {
    const project = new ProjectStorage(this.link, await this.projects.open(projectId), this.catalogue);
    await project.load(settle);
    return project;
  }

  /* where the data is kept, by the name of the backend */
  get keptIn(): string {
    return this.link.backend.name;
  }
  get state(): BackendState {
    return this.link.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.link.onState(listener);
  }
  /* what the backend says of where it keeps the data, where there is something to say (backend.ts) */
  get notice(): string {
    return this.link.notice;
  }
  onNotice(listener: () => void): () => void {
    return this.link.onNotice(listener);
  }
  /* whether the backend can drop what the visitor did and take the published version again, and does it (backend.ts) */
  get canStartOver(): boolean {
    return this.link.canStartOver;
  }
  startOver(): Promise<void> {
    return this.link.startOver();
  }
  /* told when an answer takes long enough to say so, and when it is there */
  onWaiting(listener: (waiting: boolean) => void): () => void {
    return this.link.onWaiting(listener);
  }
  /* told once after changes this page did not cause itself: another window, another user, or a connection that was
     away */
  onForeign(listener: () => void): () => void {
    return this.link.onForeign(listener);
  }
  /* told of each change a store took, the page's own as well, by the store's name */
  onApplied(listener: (store: string) => void): () => void {
    return this.link.onApplied(listener);
  }
}

/* Picks the backend this visit uses and connects to it. A page's address can ask for one with ?backend=…, and for a
   hosted service with ?service=wss://…; the choice is kept for the visit, so it holds from page to page. */
export async function connect(inPage?: BackendName): Promise<Storage> {
  const choice = chosen(inPage);
  /* what a backend loads before it answers, the page waits for before it shows itself (common/boot.ts) */
  const root = typeof document === 'undefined' ? null : document.documentElement;
  root?.classList.add('loading');
  let backend: Backend;
  try {
    backend = await backendFor(choice, visit.get('service'));
  } catch (error) {
    root?.classList.remove('loading');
    throw error;
  }
  /* a worker that starts on the examples writes them before it answers the first call that needs them: the page
     waits for that too. The showcase on a clone says where its clone stands on a page of its own. */
  const worker = backend as {
    clone?: { state: string };
    onClone?(listener: (state: { state: string }) => void): () => void;
  };
  if (backend.name !== 'clone' && worker.onClone && worker.clone?.state === 'preparing') {
    const stop = worker.onClone(state => {
      if (state.state === 'preparing') return;
      root?.classList.remove('loading');
      stop();
    });
  } else root?.classList.remove('loading');
  return new Storage(backend);
}

/** Whether this visit is the showcase on a clone (etalii.adp spec 105), whose accounts are kept in this browser
    (amendment 1). */
export const visitsClone = (): boolean => chosen().split(':')[0] === 'clone';

/** Whether this visit's storage is served in the page, by its worker (etalii.adp spec 109): what it deletes is gone
    for good, as on a clone, since nothing outside the browser keeps it. */
export const servedInPage = (): boolean => !['workspace', 'admin', 'hosted'].includes(chosen().split(':')[0]);

/** Where the commits of a repository with no remote stay, as the status bar's warning says it (etalii.adp spec 106,
    FR-010): on the computer the program runs on, on the server of a hosted service, or in this browser. */
export const commitsStay = (): string => {
  const name = chosen().split(':')[0];
  return name === 'workspace' || name === 'admin'
    ? 'on this computer'
    : name === 'hosted'
      ? 'on the server'
      : 'in this browser';
};

/* the backend this visit uses, taking in what the page's address asks for */
function chosen(inPage?: BackendName): string {
  const asked = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  const backend = asked.get('backend');
  const service = asked.get('service');
  if (backend !== null)
    visit.set('backend', (BACKENDS as readonly string[]).includes(backend.split(':')[0]) ? backend : '');
  if (service !== null) visit.set('service', service);
  /* a page says on its first element which storage it starts with, where that is not the one in the page: the program
     that serves a real workspace built its pages so */
  const own = typeof document === 'undefined' ? '' : (document.documentElement.dataset.storage ?? '');
  /* a page that has a storage in the page of its own, as the administration portal has its example, starts with that
     one wherever no program served it: the storage a visit asked for holds the example of the user portal */
  const visited = visit.get('backend');
  /* the showcase on a clone has the administration portal in its worker too (etalii.adp spec 105, T028) */
  return inPage && !own
    ? inPage === 'administration' && visited.split(':')[0] === 'clone'
      ? 'clone:admin'
      : inPage
    : visited || own || DEFAULT_BACKEND;
}

/* The storage of the shared view of a collaboration (spec 102): the shared drawing alone, as the host sent it, which
   the page draws as any project; and the backend that is handed what the host sends from then on. */
export { GuestBackend, type GuestPort, type Welcomed } from '../service/backends/guest';
export { ScopeGuestBackend, type ScopePort } from '../service/backends/guest/scope';
export { guestServer } from '../service/backends/worker';
