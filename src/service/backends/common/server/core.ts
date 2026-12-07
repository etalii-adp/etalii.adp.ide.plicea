/* A backend's inside, when the backend is in this page: one object that answers every call of the contract from state
   it holds in memory. It takes and gives encoded messages, as a service behind a connection would, so nothing a caller
   holds is shared with it. What it starts from is a seed; keeping its state, or not, is up to the backend around it. */
import {
  create,
  fromBinary,
  toBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { methodName, Refused } from '../../../../storage/backend';
import type { CatalogueSnapshot, IconsSnapshot, Kind } from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { EventSchema, type Event } from '../../../../storage/gen/adp/storage/v1/envelope_pb';
import type { HistoryEntry } from '../../../../storage/gen/adp/storage/v1/history_pb';
import { KeptProjectSchema, type KeptProject } from '../../../../storage/gen/adp/storage/v1/kept_pb';
import {
  ProjectsSnapshotSchema,
  WorkspaceSchema,
  type Project,
  type ProjectsSnapshot,
} from '../../../../storage/gen/adp/storage/v1/projects_pb';
import type { Document } from '../../../../storage/gen/adp/storage/v1/content_pb';
import type { Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import type { Settings } from '../../../disk/settings';
import { Connection } from './open-levels';
import type { Seed } from './seed';

/* one call: its id, the user it is made for, and the connection it came over, where it came over one */
export interface Call {
  id: string;
  user: string;
  connection?: Connection;
}

interface Handler {
  input: DescMessage;
  output: DescMessage;
  run: (request: never, call: Call) => unknown;
  /* answered afresh every time it is sent, with nothing remembered of its answer */
  afresh: boolean;
}

/* how many answers are remembered, so a command that is sent again is not carried out twice */
const REMEMBERED = 400;

export class Server {
  private readonly handlers = new Map<string, Handler>();
  private readonly watchers = new Set<{ listener: (event: Event) => void; connection: Connection }>();
  private readonly answered = new Map<string, Uint8Array | Refused>();
  /* the commands that are carried out at this moment, by who sent them under which id */
  private readonly underWay = new Map<string, Promise<Uint8Array>>();
  /* told after a call changed something that is kept: the ids of the projects it changed, of those where only a
     window's own state changed, which nobody else needs to hear of, and of those where the conversations with the agent
     changed */
  applied: (projectIds: string[], quietIds: string[], talkedIds: string[]) => void = () => {
    /* nothing keeps it */
  };
  readonly changed = new Set<string>();
  readonly quiet = new Set<string>();
  /* the conversations with the agent are the user's own: another window takes them in, and the project is as it was */
  readonly talked = new Set<string>();
  user = '';

  on<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    run: (request: MessageShape<I>, call: Call) => MessageInitShape<O> | Promise<MessageInitShape<O>>,
    afresh = false,
  ): void {
    this.handlers.set(methodName(method), {
      input: method.input,
      output: method.output,
      run: run as Handler['run'],
      afresh,
    });
  }

  /* answers one call: the encoded response, or a Refused thrown */
  async handle(method: string, request: Uint8Array, id: string, connection?: Connection): Promise<Uint8Array> {
    /* an answer is remembered for who it was given to: another account that sends the same id is answered afresh */
    const key = (connection?.account ?? '') + '/' + id;
    const before = this.answered.get(key);
    if (before) {
      if (before instanceof Refused) throw before;
      return before;
    }
    const handler = this.handlers.get(method);
    if (!handler) throw new Error(`No such call: ${method}`);
    if (handler.afresh) return this.carryOut(handler, key, request, id, connection);
    /* A command that is sent again while it is still carried out, as after a connection that was lost, is carried out
       once: both are answered with the one answer. */
    let going = this.underWay.get(key);
    if (!going) {
      going = this.carryOut(handler, key, request, id, connection).finally(() => this.underWay.delete(key));
      this.underWay.set(key, going);
    }
    return going;
  }
  private async carryOut(
    handler: Handler,
    key: string,
    request: Uint8Array,
    id: string,
    connection?: Connection,
  ): Promise<Uint8Array> {
    try {
      const result = await handler.run(fromBinary(handler.input, request) as never, {
        id,
        user: this.user,
        connection,
      });
      const bytes = toBinary(handler.output, create(handler.output, result as MessageInitShape<DescMessage>));
      if (!handler.afresh) this.remember(key, bytes);
      return bytes;
    } catch (error) {
      if (error instanceof Refused && !handler.afresh) this.remember(key, error);
      throw error;
    } finally {
      this.settle();
    }
  }
  /* says which projects changed since it was last said */
  settle(): void {
    if (!this.changed.size && !this.quiet.size && !this.talked.size) return;
    const ids = [...this.changed];
    const talked = [...this.talked];
    const quiet = [...this.quiet].filter(name => !this.changed.has(name) && !this.talked.has(name));
    this.changed.clear();
    this.quiet.clear();
    this.talked.clear();
    this.applied(ids, quiet, talked);
  }
  /* Carries out something nobody called for at that moment, such as an answer that is ready later. A backend that keeps
     its state puts its own way of doing that here, so the change is kept as a call's would be. */
  later: (run: () => void) => void = run => {
    run();
    this.settle();
  };
  private remember(key: string, answer: Uint8Array | Refused): void {
    this.answered.set(key, answer);
    if (this.answered.size > REMEMBERED) this.answered.delete(this.answered.keys().next().value!);
  }

  /* tells what changed in a store: every connection the same, or each what is for it, and a connection nothing is
     for is not told */
  emit<D extends DescMessage>(
    store: string,
    projectId: string,
    revision: number,
    call: Call,
    schema: D,
    changes: MessageInitShape<D> | MessageShape<D> | ((connection: Connection) => MessageInitShape<D> | null),
  ): void {
    const event = (told: MessageInitShape<D> | MessageShape<D>): Event =>
      create(EventSchema, {
        store,
        projectId,
        revision,
        cause: call.id,
        user: call.user,
        changes: toBinary(schema, create(schema, told as MessageInitShape<D>)),
      });
    const same = typeof changes === 'function' ? undefined : event(changes);
    for (const watcher of [...this.watchers]) {
      if (same) {
        watcher.listener(same);
        continue;
      }
      const told = (changes as (connection: Connection) => MessageInitShape<D> | null)(watcher.connection);
      if (told) watcher.listener(event(told));
    }
  }
  /* every connection something is told to */
  connections(each: (connection: Connection) => void): void {
    for (const watcher of this.watchers) each(watcher.connection);
  }
  /* what changes is told to a listener, as it is for the connection the listener is of */
  watch(listener: (event: Event) => void, connection = new Connection()): () => void {
    const watcher = { listener, connection };
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  }
}

/* one step that can be taken back: the project as it was before it, and after once it was taken back */
export interface Step {
  entry: HistoryEntry;
  before: Uint8Array;
  after?: Uint8Array;
}

/* an open project: what is kept of it, and what is worked out from that */
export interface ProjectState {
  id: string;
  kept: KeptProject;
  items: Map<string, Item>;
  documents: Map<string, Document>;
  steps: Step[];
  undone: Step[];
  historyRevision: number;
}

/* the workspace the example's person starts with, and the folder the example's projects are in */
export const FIRST_WORKSPACE = 'default';
export const FIRST_FOLDER = '~/git';

export class World {
  readonly server = new Server();
  readonly kinds = new Map<string, Kind>();
  readonly projects: ProjectsSnapshot;
  private readonly open = new Map<string, ProjectState>();
  signedIn = false;

  constructor(
    readonly seed: Seed,
    readonly catalogue: CatalogueSnapshot,
    readonly icons: IconsSnapshot,
    kept: Iterable<[string, Uint8Array]> = [],
  ) {
    for (const kind of catalogue.kinds) this.kinds.set(kind.name, kind);
    this.projects = create(ProjectsSnapshotSchema, {
      revision: 1,
      projects: seed.projects,
      lastOpenedId: seed.lastOpenedId,
    });
    /* the example's person has one workspace, which holds the projects of the example (spec 101, FR-050); a seed with
       no project has none, as a backend with no workspaces */
    if (this.projects.projects.length) {
      this.projects.workspaces.push(
        create(WorkspaceSchema, { id: FIRST_WORKSPACE, name: 'Default', folder: FIRST_FOLDER }),
      );
      for (const project of this.projects.projects) project.workspaceId = FIRST_WORKSPACE;
      this.countWorkspaces();
    }
    this.server.user = seed.user.name ?? '';
    for (const [id, bytes] of kept) this.adopt(id, bytes);
  }

  /* says of every workspace how many projects it holds */
  countWorkspaces(): void {
    for (const workspace of this.projects.workspaces)
      workspace.repositories = this.projects.projects.filter(project => project.workspaceId === workspace.id).length;
  }

  /* answers a call on one project: what answers it is handed the project that its request names */
  on<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    run: (
      state: ProjectState,
      request: MessageShape<I>,
      call: Call,
    ) => MessageInitShape<O> | Promise<MessageInitShape<O>>,
  ): void {
    this.server.on(method, (request, call) =>
      run(this.project((request as { projectId?: string }).projectId ?? ''), request, call),
    );
  }

  /* an open project, opened from the seed when it is asked for the first time */
  project(id: string): ProjectState {
    const known = this.open.get(id);
    if (known) return known;
    const about = this.projects.projects.find(project => project.id === id);
    if (!about) throw new Refused('unknown', 'That project is not here.');
    const start = this.seed.project(about, this);
    if (typeof start === 'string') throw new Refused('unavailable', start);
    return this.index(id, create(KeptProjectSchema, { ...start, seed: this.seed.version }));
  }
  /* takes kept state in place of what is open; kept state of another seed is left behind */
  adopt(id: string, bytes: Uint8Array): boolean {
    let kept: KeptProject;
    try {
      kept = fromBinary(KeptProjectSchema, bytes);
    } catch {
      return false;
    }
    if (kept.seed !== this.seed.version || !kept.solution) return false;
    if (kept.made) this.list(kept.made, id);
    this.index(id, kept);
    return true;
  }
  /* takes a project that was just made here: it is listed first, and open */
  adoptMade(kept: KeptProject): ProjectState {
    const about = kept.made!;
    this.list(about, about.id);
    const state = this.index(about.id, kept);
    this.made(about.id, this.keep(about.id));
    return state;
  }
  /* told when a project was made here, with what is kept of it; a backend that keeps nothing else can still carry it to
     the next page */
  made: (id: string, bytes: Uint8Array) => void = () => {
    /* nothing carries it */
  };
  /* told after a command that can be taken back was carried out, taken back or done again: what is worked out from a
     project beside its stores, as what the administration portal knows of its users, is told then */
  stepped: (state: ProjectState, call: Call) => void = () => {
    /* nothing is worked out from it */
  };
  /* what a level's .adp holds beside what every level's does, where a kind keeps more there */
  settingsMore: (state: ProjectState, owner: Item, settings: Settings) => void = () => {
    /* nothing more */
  };
  /* told when a project that was made here is gone with its workspace: what carried it lets go of it */
  unmade: (id: string) => void = () => {
    /* nothing carried it */
  };
  /* takes projects off the list and out of what is open, as where their workspace is deleted */
  drop(ids: readonly string[]): void {
    this.projects.projects = this.projects.projects.filter(project => !ids.includes(project.id));
    if (ids.includes(this.projects.lastOpenedId)) this.projects.lastOpenedId = this.projects.projects[0]?.id ?? '';
    for (const id of ids) {
      this.open.delete(id);
      this.unmade(id);
    }
    this.countWorkspaces();
  }
  /* a project that was made here is in the list of projects, before the ones the seed brought; one of a workspace
     that is not here, as after the page was opened again, is in the first */
  private list(about: Project, id: string): void {
    if (about.id !== id || this.projects.projects.some(project => project.id === id)) return;
    if (!this.projects.workspaces.some(workspace => workspace.id === about.workspaceId))
      about.workspaceId = this.projects.workspaces[0]?.id ?? '';
    this.projects.projects.unshift(about);
    this.countWorkspaces();
  }
  /* the projects that are open here */
  opened(): string[] {
    return [...this.open.keys()];
  }
  /* what is kept of a project, encoded */
  keep(id: string): Uint8Array {
    return toBinary(KeptProjectSchema, this.project(id).kept);
  }

  private index(id: string, kept: KeptProject): ProjectState {
    const was = this.open.get(id);
    const state: ProjectState = {
      id,
      kept,
      items: new Map(kept.solution!.items.map(item => [item.id, item])),
      documents: new Map(kept.documents.map(kept => [kept.itemId, kept])),
      steps: was?.steps ?? [],
      undone: was?.undone ?? [],
      historyRevision: was?.historyRevision ?? 1,
    };
    this.open.set(id, state);
    return state;
  }
  /* puts back what a step holds, keeping the window's own state, the conversations with the agent and the revisions of
     the stores */
  restore(state: ProjectState, bytes: Uint8Array): ProjectState {
    const kept = fromBinary(KeptProjectSchema, bytes);
    kept.workbench = state.kept.workbench;
    kept.agent = state.kept.agent;
    /* the revisions only ever go up: a store that already heard of a later one would take what is put back for old
       news */
    kept.solution!.revision = state.kept.solution!.revision;
    kept.levels!.revision = state.kept.levels!.revision;
    kept.git!.revision = state.kept.git!.revision;
    kept.status!.revision = state.kept.status!.revision;
    kept.contentRevision = state.kept.contentRevision;
    return this.index(state.id, kept);
  }
}
