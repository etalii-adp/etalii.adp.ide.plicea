/* The projects that are open in the program: each is read from its folder when somebody of whose list it is asks for it
   first, and from then on what changes in its folder is told to the connections that have it open, each what is in
   the levels it holds open (research R5, R11). */
import { ignored } from '../../../log';
import { join } from 'node:path';
import type { DescMessage, MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import type { Connection } from '../../common/open-levels';
import { ContentChangesSchema } from '../../../storage/gen/adp/storage/v1/content_pb';
import { LevelsSnapshotSchema } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { SolutionChangesSchema } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { StatusSnapshotSchema } from '../../../storage/gen/adp/storage/v1/status_pb';
import { WatchedRoot } from '../../../git/program/status';
import { underLink } from '../../../git/program/within';
import { DiskProject } from '../project';
import type { ItemInit, Node } from '../nodes';
import { ProjectChecks } from '../folder-checks';
import { ProjectTold } from '../told-findings';
import { endWorkersIn } from '../tool-workers';
import { watch } from '../watch';
import { Changes } from '../write';
import { Commands } from './history';
import { accountOf, type Workspace } from './shared';
import { toolSettingsIn } from './layers';
import type { Opened, OpenedProjects } from './faces';

export type { Opened };
import { problemsOf, statusOf } from './status';

/* the repositories the links of a project read, as far as git says something of them */
const linkedOf = (disk: DiskProject): string =>
  JSON.stringify(
    [...disk.linkedRoots(), ...disk.ownRoots()].map(({ link, followed }) => [
      link.id,
      link.found.name,
      followed.ref,
      followed.commit,
      followed.heads,
      followed.folder,
    ]),
  );

/* what is told that no call caused: a change somebody made in the folder */
const NOBODY: Call = { id: '', user: '' };
/* A change the watching saw is read once the command that is being carried out is done. A command writes several
   files one after the other (a rename moves a folder and writes two .adp files), and the watching names the first of
   them while the others are still to come: read then, the project is half of the change, told as a change of somebody
   else, and the rest of it is told once more right after. Waiting for the command's turn, it is read as the command
   left it, which the command has told already. */
function afterTurn(opened: Opened, run: () => Promise<void>): Promise<void> {
  const next = opened.turn.then(run, run);
  opened.turn = next.catch(ignored('workspace/stores/opened'));
  return next;
}

/* an item as a connection is sent it: with the ids of its children where it holds the item's level open */
export const sent = (projectId: string, item: ItemInit, connection: Connection | undefined): ItemInit =>
  connection?.holds(projectId, item.id ?? '') ? item : { ...item, children: [] };

/* The projects a program has open, each opened once for all who ask, and told when git changed one by itself. */
export class OpenProjects implements OpenedProjects {
  private readonly open = new Map<string, Promise<Opened>>();
  /* told when what git says of a project is another, and no call of the program made it so */
  gitChanged: (opened: Opened) => void = () => undefined;

  constructor(private readonly workspace: Workspace) {}

  /* a project that is open or being opened, by its id, without a call: undefined where it is not */
  known(projectId: string): Promise<Opened> | undefined {
    return this.open.get(projectId);
  }
  /* the ids of the projects that are open or being opened */
  ids(): string[] {
    return [...this.open.keys()];
  }

  /* The project a call names. It has to be one of the list of who makes the call: nobody opens a folder by an id they
     were not given. */
  async of(call: Call, projectId: string): Promise<Opened> {
    const account = accountOf(this.workspace, call);
    const listed = await this.workspace.listed(account, projectId);
    if (!listed) {
      throw new Refused('unknown', 'That project is not in your list.');
    }
    let opened = this.open.get(projectId);
    if (!opened) {
      opened = this.start(projectId, join(listed.repository, ...listed.root.split('/').filter(Boolean)));
      this.open.set(projectId, opened);
      /* a folder that could not be opened is tried again the next time it is asked for */
      opened.catch(() => this.open.delete(projectId));
    }
    return opened;
  }
  private async start(projectId: string, folder: string): Promise<Opened> {
    /* the versions of the tools the project runs, before anything of it is read with them */
    const tools = this.workspace.tools;
    if (!tools) {
      return this.started(projectId, folder);
    }
    await tools.follow(projectId, folder);
    return tools.within(projectId, () => this.started(projectId, folder));
  }
  private async started(projectId: string, folder: string): Promise<Opened> {
    const read = (): Promise<DiskProject> =>
      DiskProject.open(
        projectId,
        folder,
        this.workspace.catalogue,
        this.workspace.links,
        this.workspace.watching?.timing,
        this.workspace.form,
      );
    let disk = await read();
    const changes = new Changes(
      join(this.workspace.folders.data, 'journal', projectId),
      path => disk.absolute(path),
      undefined,
      undefined,
      path => {
        disk.writable(path);
      },
      path => disk.holds(path),
    );
    /* A command an earlier run of the program stopped in the middle of is taken back before anything is read. Where a
       file of it is under a link is known once the links are followed, and the project is read anew after it. */
    const back = await changes.recover(() => disk.levelsRead());
    if (back.length) {
      disk = await read();
    }
    for (const label of back) {
      disk.notices.push(
        `The program stopped in the middle of a change the last time: ${label}. The change was taken back, and the files are as they were before it.`,
      );
    }
    const opened: Opened = {
      disk,
      changes,
      commands: new Commands(),
      turn: Promise.resolve(),
      revisions: { solution: 1, content: 1, levels: 1, status: 1, history: 1, git: 1 },
      git: new WatchedRoot(
        disk.where.repository,
        disk.where.root,
        () => {
          this.gitChanged(opened);
        },
        this.workspace.watching?.timing,
        this.workspace.watching?.watcher,
      ),
      roots: new Map(),
      levels: '',
      conflicted: [],
      conflictsKnown: false,
      linkedRoots: linkedOf(disk),
      asked: new Set(),
      knowing: Promise.resolve(),
      checks: new ProjectChecks(
        disk,
        run => (this.workspace.tools ? this.workspace.tools.within(projectId, run) : run()),
        () => this.tellStatus(opened),
      ),
      told: new ProjectTold(() => this.tellStatus(opened)),
      stop: () => undefined,
      stopped: false,
      linked: new Map(),
    };
    /* the settings of its tools, which its files are checked with, before any is */
    disk.useToolSettings(await toolSettingsIn(this.workspace, disk.folder));
    /* The whole of it is read beside what is asked for; what goes wrong in it is found by whoever waits for it. A
       large project is shown before its files were looked at: what is wrong in them is told when they were. */
    disk
      .levelsRead()
      .then(async () => {
        this.watchLinks(opened);
        opened.levels = JSON.stringify(disk.levels());
        const before = disk.large() ? JSON.stringify(problemsOf(disk, opened.conflicted)) : '';
        await disk.whole(true);
        if (!opened.stopped) {
          opened.checks.start();
        }
        if (!before || JSON.stringify(problemsOf(disk, opened.conflicted)) === before) {
          return;
        }
        await this.tellStatus(opened);
      })
      .catch(ignored('workspace/stores/opened'));
    const unwatch = watch(
      disk.folder,
      {
        changed: paths => afterTurn(opened, () => this.changed(projectId, paths)),
        /* where the system cannot watch, the levels somebody holds open are read again, and the files beside them */
        held: () => this.held(projectId, disk),
        /* where the system says that something changed and not what, every level that was read is: one nobody holds
           open shows in the level above it, and what is wrong in its files shows in the Problems */
        read: () => disk.readFolders(),
        says: this.workspace.says,
      },
      this.workspace.watching?.timing,
      this.workspace.watching?.watcher,
    );
    opened.stop = () => {
      opened.stopped = true;
      unwatch();
      for (const stop of opened.linked.values()) {
        stop();
      }
      opened.linked.clear();
      opened.checks.stop();
      opened.told.stop();
      endWorkersIn(disk.id);
      for (const root of [opened.git, ...opened.roots.values()]) {
        root.stop();
      }
    };
    return opened;
  }
  /* Watches the folders the project's links lead to, where such a folder is read as it is checked out: what changes
     there is a change under the link (research R11). A folder no link leads to any more is let go. */
  private watchLinks(opened: Opened): void {
    const { disk } = opened;
    this.rootLinks(opened);
    const wanted = new Map(disk.checkedOut().map(link => [`${link.path}\n${link.folder}`, link]));
    for (const [key, stop] of opened.linked) {
      if (!wanted.has(key)) {
        stop();
        opened.linked.delete(key);
      }
    }
    for (const [key, link] of wanted) {
      if (!opened.linked.has(key)) {
        opened.linked.set(
          key,
          watch(
            link.folder,
            {
              changed: paths =>
                afterTurn(opened, () =>
                  this.changed(
                    disk.id,
                    paths.map(path => underLink(link.path, path)),
                  ),
                ),
              /* where the system cannot watch it: the levels under the link that somebody holds open */
              held: () =>
                this.held(disk.id, disk).flatMap(path =>
                  path.startsWith(`${link.path}/`) ? [path.slice(link.path.length + 1)] : [],
                ),
              read: () =>
                disk
                  .readFolders()
                  .flatMap(path => (path.startsWith(`${link.path}/`) ? [path.slice(link.path.length + 1)] : [])),
              says: this.workspace.says,
            },
            this.workspace.watching?.timing,
            this.workspace.watching?.watcher,
          ),
        );
      }
    }
  }
  /* What git says of each folder a link reads as it is checked out: a root of its own, of the repository that folder
     is in, which may be the project's. One whose link is gone, or leads elsewhere, is let go. */
  private rootLinks(opened: Opened): void {
    if (opened.stopped) {
      return;
    }
    const wanted = new Map(opened.disk.ownRoots().map(one => [one.link.id, one]));
    for (const [id, root] of opened.roots) {
      const now = wanted.get(id);
      if (now?.followed.tree !== root.repository || now.followed.root !== root.root || now.link.path !== root.at) {
        root.stop();
        opened.roots.delete(id);
      }
    }
    for (const [id, { link, followed }] of wanted) {
      if (!opened.roots.has(id)) {
        opened.roots.set(
          id,
          new WatchedRoot(
            followed.tree,
            followed.root,
            () => {
              this.gitChanged(opened);
            },
            this.workspace.watching?.timing,
            this.workspace.watching?.watcher,
            link.path,
          ),
        );
      }
    }
  }
  /* the folders of the levels a connection holds open */
  private held(projectId: string, disk: DiskProject): string[] {
    const paths = new Set<string>();
    this.workspace.server.connections(connection => {
      for (const id of connection.held(projectId)) {
        const node = disk.node(id);
        if (node) {
          paths.add(node.path ? node.path + '/.' : '.');
        }
      }
    });
    return [...paths];
  }
  /* stops watching every folder, when the program stops */
  close(): void {
    for (const opened of this.open.values()) {
      opened
        .then(one => {
          one.stop();
        })
        .catch(ignored('workspace/stores/opened'));
    }
    this.open.clear();
  }

  /* tells something of a project to the connections that have it open */
  private emit<D extends DescMessage>(
    opened: Opened,
    store: 'Solution' | 'Content' | 'Levels' | 'Status',
    schema: D,
    changes: (connection: Connection) => MessageInitShape<D>,
    call: Call = NOBODY,
  ): void {
    const { disk } = opened;
    const key = store.toLowerCase() as keyof Opened['revisions'];
    this.workspace.server.emit(store, disk.id, ++opened.revisions[key], call, schema, connection =>
      connection.holds(disk.id, disk.root.id) ? changes(connection) : null,
    );
  }

  /* what is wrong is told as it is now: the errors of the files, and the files git says are in conflict */
  async tellStatus(opened: Opened, call: Call = NOBODY): Promise<void> {
    const told = { revision: opened.revisions.status + 1, ...(await statusOf(this.workspace, opened)) };
    this.emit(opened, 'Status', StatusSnapshotSchema, () => told, call);
  }

  /* Paths of a project's folder changed, each from its root folder: the folders they are in are read again, and what
     differs is told. call is the call that changed them, where it was one. What git says is told too where the items
     are other ones. forGit is for the one who tells what git says, who asks before it does: git named the paths, which
     is not to say that a file changed just now, and what git says is the asker's own to tell. */
  async changed(projectId: string, paths: Iterable<string>, call: Call = NOBODY, forGit = false): Promise<void> {
    const opened = await this.open.get(projectId)?.catch(ignored('workspace/stores/opened'));
    if (!opened) {
      return;
    }
    const { disk } = opened;
    /* a file that changed is a change git may say something else of; paths git itself named were read from its
       state a moment ago */
    if (!forGit) {
      paths = [...paths];
      const under = (at: string): boolean => [...paths].some(path => path.startsWith(at + '/'));
      const own = [...opened.roots.values()].filter(root => under(root.at));
      for (const root of [opened.git, ...own]) {
        void root.refresh().catch(ignored('workspace/stores/opened'));
      }
    }
    paths = [...paths];
    const differs = await disk.refresh(paths);
    this.watchLinks(opened);
    /* a link that is new or gone, or that reads another commit, is another repository in what git says (FR-041) */
    const linkedRoots = linkedOf(disk);
    const relinked = linkedRoots !== opened.linkedRoots;
    let toldGit = false;
    opened.linkedRoots = linkedRoots;
    if (differs.upserted.length || differs.removed.length) {
      const items = await disk.items(differs.upserted);
      const parentOf = (node: Node): string => node.parent?.id ?? '';
      this.emit(
        opened,
        'Solution',
        SolutionChangesSchema,
        connection => {
          /* a level that is gone is no longer held open */
          connection.let(
            disk.id,
            connection.held(disk.id).filter(id => !disk.node(id)),
          );
          return {
            upserted: items
              .filter(item => !item.parentId || connection.holds(disk.id, item.parentId))
              .map(item => sent(disk.id, item, connection)),
            removed: differs.removed.filter(node => connection.holds(disk.id, parentOf(node))).map(node => node.id),
          };
        },
        call,
      );
      /* What git says of a file is told under the item the file is of, and that is another once an item is new or
         gone: a file that was deleted is of the folder it was in. What git itself says may have been told before the
         folders were read again, so it is told once more as it is under the items there are now. */
      if (call === NOBODY && !forGit) {
        toldGit = true;
        this.gitChanged(opened);
      }
    }
    if (relinked && !toldGit && !forGit) {
      this.gitChanged(opened);
    }
    if (differs.stale.length || (differs.files && !forGit)) {
      this.emit(opened, 'Content', ContentChangesSchema, () => ({ stale: differs.stale.map(node => node.id) }), call);
    }
    /* what spans the project is told once the whole of it was read */
    await disk.whole();
    opened.checks.changed(paths);
    opened.told.changed(paths as string[]);
    const levels = JSON.stringify(disk.levels());
    if (levels !== opened.levels) {
      opened.levels = levels;
      const told = { revision: opened.revisions.levels + 1, levels: disk.levels() };
      this.emit(opened, 'Levels', LevelsSnapshotSchema, () => told, call);
    }
    if (differs.errors) {
      await this.tellStatus(opened, call);
    }
    await this.workspace.touched?.(projectId);
  }
}
