/* The storage of the pages. Everything a page shows that is data comes from here, and everything it changes goes
   through here: a page asks a store, and the store asks the backend the visit uses. A page never reaches a backend, the
   messages of the contract, or the browser's own storage.

  connect()            picks the backend and gives the stores every page can use: catalogue, identity, projects
  storage.open(id)     opens a project and gives its stores: solution, levels, content, git, status, workbench, history, agent
  visit, personal      what this browser keeps by itself, in local.ts */
import { ignored } from '../log';
import { methodName, type Backend, type BackendState } from './backend';
import { Git } from './gen/adp/storage/v1/git_pb';
import { History } from './gen/adp/storage/v1/history_pb';
import { Link } from './link';
import { AdminStore } from './stores/admin';
import { AgentStore } from './stores/agent';
import { ToolsStore } from './stores/tools';
import { CatalogueStore } from './stores/catalogue';
import { ContentStore } from './stores/content';
import { GitStore } from './stores/repository/git';
import { HistoryStore } from './stores/repository/history';
import { IdentityStore } from './stores/identity';
import { LayersStore } from './stores/layers';
import { LevelsStore } from './stores/levels';
import { ProjectsStore } from './stores/projects';
import { SolutionStore } from './stores/solution';
import { StatusStore } from './stores/repository/status';
import { WorkbenchStore } from './stores/workbench';
import type { Done } from './views/documents';
import type { ProjectInfo } from './views';

export { Refused, Unreachable } from './backend';
export type { BackendState } from './backend';
export { copied } from './local/session-kept';
export { lastLayout, looks, personal, updateLater, visit } from './local';
export type { Copied } from './local/session-kept';
export { CHANGES, FILES_AT_ONCE, IN_THE_WAY, PUSH_ACTION, REJECTED } from './changes';
export { pictureType } from './pictures';
export { mergedText } from './merge-text';
export { mergedDocument } from './collaborate/patch';
export type {
  KindName,
  ToolName,
  ToolWord,
  KindInfo,
  Vcs,
  ViewMode,
  Severity,
  Point,
  RepoLink,
  Relation,
  Note,
  NoteBox,
  NoteChange,
  Item,
  Writable,
  Problem,
  ItemChecked,
  IconChoice,
  IconGroup,
  UserInfo,
  ProjectInfo,
  WorkspaceInfo,
  Commit,
  LogFilter,
  CommitDetails,
  FileNamed,
  FileDifference,
  Conflict,
  FileOf,
  ShelvedFile,
} from './views';
export type {
  Between,
  LineBy,
  ResetWay,
  GitRef,
  GitRemote,
  LinkedRepository,
  ChangedFile,
  Change,
  Changelist,
  Shelved,
  UpdateWay,
  UpdateInfo,
  Outgoing,
  Compared,
  CheckoutWay,
  FileText,
  FileState,
} from './views/git';
export type {
  SolutionSizeInfo,
  WizardOptionInfo,
  WizardQuestionInfo,
  RecipeElementInfo,
  RecipeInfo,
  RecipeAreaInfo,
  ProjectExampleInfo,
  WizardFieldInfo,
  WizardToolInfo,
  HostingServiceInfo,
  ProjectAnswers,
} from './views/wizard';
export type {
  AgentMessage,
  ConversationInfo,
  Done,
  LinkableItem,
  LinkableDocument,
  ItemInDocument,
  DocMode,
  CanvasView,
  EditorsKept,
  WindowState,
  DeepReadonly,
} from './views/documents';
export type { Icons } from './stores/catalogue';
export type { Added, Query, Removed } from './stores/search';
export type { NoteAdded } from './stores/levels';
export type { LayerValues, StoredLayer } from './stores/layers';
export type { GitInfo, RepositoryInfo, SizeInfo, UserFacts } from './stores/admin';

/* How long a page that is drawn before git answered waits for it all the same, in milliseconds. Where git starts
   quickly, as on Linux, it is there by then: the page is drawn once, with it, and what git says has no turn after all
   that the drawing asks of the program. */
const GIT_AT_ONCE = 200;
const soon = async (read: Promise<void>): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<void>(done => (timer = setTimeout(done, GIT_AT_ONCE)));
  await Promise.race([read.catch(ignored('storage/index')), over]);
  clearTimeout(timer);
};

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
  /* what a tool's page asks its own service, and what that service tells it */
  readonly tools: ToolsStore;
  /* the levels of the settings of the Settings dialog that the storage keeps */
  readonly layers: LayersStore;
  /* once what git says is there; refused where it cannot be read. A page that is drawn before it waits for nothing of
     git's: the parts that show it are drawn again when it is there. */
  gitRead: Promise<void> = Promise.resolve();
  private again: Promise<void> | null = null;

  private readonly link: Link;
  readonly info: ProjectInfo;

  constructor(link: Link, info: ProjectInfo, catalogue: CatalogueStore) {
    this.link = link;
    this.info = info;

    const id = info.id;
    this.solution = new SolutionStore(link, id, () => {
      this.resync();
    });
    this.levels = new LevelsStore(link, id, this.solution);
    this.git = new GitStore(link, id, this.solution);
    this.status = new StatusStore(link, id, this.solution);
    this.content = new ContentStore(link, id, this.solution, catalogue);
    this.workbench = new WorkbenchStore(link, id);
    this.history = new HistoryStore(link, id);
    this.agent = new AgentStore(link, id, this.solution);
    this.tools = new ToolsStore(link, id);
    this.layers = new LayersStore(link, id);
  }

  /* Reads everything of the project: the hierarchy first, because the others say things about its items. The items
     they name are read by the end, wherever they are in the hierarchy; a page that reads more beside them says that
     it waits for them itself (settled), and what git says is read beside it all and waited for a moment only (gitRead,
     GIT_AT_ONCE): git is several programs started one after the other, each up to 0.4 seconds on Windows. */
  async load(settle = true): Promise<void> {
    /* what the window kept is read beside the hierarchy: it names items wherever they are, and the levels it had open */
    const kept = this.workbench.load();
    kept.catch(ignored('storage/index'));
    const hierarchy = this.solution.load();
    /* the documents the hierarchy shows are those of items found in it: they are asked for beside it */
    const content = this.content.load();
    content.catch(ignored('storage/index'));
    await hierarchy;
    this.gitRead = settle ? this.git.load() : this.git.loadBeside();
    this.gitRead.catch(ignored('storage/index'));
    await Promise.all([
      this.levels.load(),
      settle ? this.gitRead : soon(this.gitRead),
      this.status.load(),
      content,
      kept.then(() => this.solution.restore(this.workbench.named(), this.workbench.state.expandedIds, this.workbench)),
      this.history.load(),
      this.agent.load(),
      /* a storage that keeps no levels of the settings leaves the defaults and the person's own in place */
      this.layers.load().catch(ignored('storage/index')),
    ]);
    if (settle) {
      await this.link.idle();
    }
  }
  /* once the items the stores name are read */
  settled(): Promise<void> {
    return this.link.idle();
  }

  /* what a refusal offers to do instead, by the name of its call; null where the page has nothing for it */
  action(method: string): (() => Promise<Done>) | null {
    if (method === methodName(Git.method.fetch)) {
      return () => this.git.fetch();
    }
    if (method === methodName(History.method.undo)) {
      return () => this.history.undo();
    }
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
      } catch (error) {
        /* the storage is away: it is read again when it is back */ ignored('storage/index')(error);
      } finally {
        this.again = null;
        this.link.tell();
      }
    });
  }
}

/* The storage of a page: its stores of the catalogue, the identity, the projects and the administration, and the
   stores of the project that is open. */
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
  get waiting(): boolean {
    return this.link.waiting;
  }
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
