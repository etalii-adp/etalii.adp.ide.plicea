/* What a guest's page holds of a shared view (etalii.adp spec 102; spec 109, research R10): a project in a worker of
   the page's own, which started on nothing and keeps its files in memory. The items the host sends are written there
   as the files of a project, each a folder or a file as its kind is kept, under the ids the host has them by; the
   program's service in the worker reads them as it reads any project and tells the page what changed. A document is
   written through the program, as its tool writes it; the canvas of a level is the canvas lines of its .adp. Nothing
   of it is read from the host's computer, and nothing is kept once the page is gone. */
import { create } from '@bufbuild/protobuf';
import type { Backend, CallOptions } from '../../../storage/backend';
import { Refused } from '../../../storage/backend';
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { Content, type Written } from '../../../storage/gen/adp/storage/v1/content_pb';
import { Projects } from '../../../storage/gen/adp/storage/v1/projects_pb';
import { Workbench, WorkbenchSnapshotSchema } from '../../../storage/gen/adp/storage/v1/workbench_pb';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import { ignored } from '../../../log';
import { starterOf } from '../../common/starters';
import { stampDocument } from '../../../loader/documents';
import { writeProject } from '../../../disk/project';
import { readSettings, readUserSettings } from '../../../disk/write-settings';
import { isFlow, isNote, isPlace, type CanvasLine, type PlaceLine } from '../../../platform/adp-file';
import { asFolder, partOf, type Given } from '../../common/given';
import { catalogue } from '../../common/catalogue';
import { leading, present } from '../../../platform/present';

/** The worker a guest's page has: the program's service in it, and the files the page writes into it. */
export interface GuestServer {
  /* the storage the worker serves */
  readonly backend: Backend;
  /* writes files into the worker's folder, each by its path from it, and takes away the ones given as null; answers
     the folder, as the program in the worker names it */
  files: (changes: ReadonlyArray<readonly [path: string, text: string | null]>) => Promise<string>;
  /* the text of files of the worker's folder; null for one that is not there */
  read: (paths: readonly string[]) => Promise<Array<string | null>>;
}

/** An item as the host names it: what it is, and the item that holds it. */
export interface Held {
  id: string;
  parent?: string;
  name: string;
  /* its kind, by name */
  kind: string;
  icon?: string;
  colour?: string;
  /* the tools that were added to it, by their types without a version */
  tools?: readonly string[];
}

/* the folder of the project in the worker's folder */
const FOLDER = 'shared';
/* the kinds of the catalogue by their names, read when asked for: the sets may be given after this module loaded (the
   shared view gives the user portal's once its packages came, client/collaborate/tools-given.ts) */
const kindsNow = (): ReadonlyMap<string, Kind> => new Map(catalogue().kinds.map(kind => [kind.name, kind]));
/* true for an item that holds items: one of a kind that has no tool */
export const isLevel = (kind: string): boolean => kindsNow().get(kind)?.tool === '';
/* the ending of a file of a kind that names none, as a plain file: what the page highlights its text by */
const endingOf = (name: string): string => /\.(?!adp$)[A-Za-z0-9]{1,12}$/.exec(name)?.[0] ?? '';
const baseOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const isSettings = (path: string): boolean => [SETTINGS_FILE, USER_SETTINGS_FILE].includes(baseOf(path));

/* the canvas of a level as the lines of its .adp */
function linesOf(canvas: CanvasDocument, here: ReadonlySet<string>): CanvasLine[] {
  return [
    ...canvas.places
      .filter(place => here.has(place.item))
      .map(place => ({ place: place.item, x: place.x, y: place.y })),
    ...canvas.flows.filter(([from, to]) => here.has(from) && here.has(to)).map(([from, to]) => ({ from, to })),
    ...canvas.notes.map(note => ({
      note: note.id,
      ...(note.of ? { of: note.of } : {}),
      by: note.author,
      at: note.addedAt,
      colour: note.colour,
      box: { x: note.x, y: note.y, width: note.width, height: note.height },
      text: note.text,
    })),
  ];
}

/* how often an item that came just now is asked for before its document is let go, and how long between */
const COMES_TRIES = 50;
const COMES_MS = 100;
/* how many of the texts a document was written as lately are kept, each by its version */
const KEPT_VERSIONS = 16;

/* The project a guest sees: what the host shared of it, held on the guest's side. */
export class GuestProject {
  /** the id the program gave the project; empty until it is there */
  id = '';
  private held: readonly Held[] = [];
  private readonly canvases = new Map<string, CanvasLine[]>();
  /* what was written of each file by its path: the text of a settings file, and of any other what its own file says
     of the item it is */
  private readonly written = new Map<string, string>();
  private folders = new Set<string>();
  /* where each item is, from the project's folder */
  private paths = new Map<string, string>();
  /* the version each document's file has, as the program last said it, and the text it was last written as */
  private readonly versions = new Map<string, string>();
  private readonly texts = new Map<string, string>();
  /* the texts each document was written as lately, by the version each got: what a page that writes on one of them
     changed it from */
  private readonly textsAt = new Map<string, Map<string, string>>();
  /* the levels where this guest placed something for itself */
  private readonly placed = new Set<string>();
  /* one thing after the other: the files, the project, and every write */
  private queue: Promise<unknown> = Promise.resolve();
  /* settles once the project is there: what the host sent of its documents by then may still be on its way into it */
  private made: Promise<unknown> = Promise.resolve();
  /* the writing of the project's files that waits for its turn: one for every canvas that came until then */
  private syncing: Promise<unknown> | undefined;

  private readonly server: GuestServer;

  private constructor(server: GuestServer, items: readonly Held[]) {
    this.server = server;

    this.held = items;
  }
  /** The project of the items a host shares, which is made at once: `ready` settles once it is there. */
  static open(
    server: GuestServer,
    items: readonly Held[],
    opens: { documentId: string; expandedIds: readonly string[] },
  ): GuestProject {
    const project = new GuestProject(server, items);
    project.made = project.make(opens);
    project.queue = project.made.catch(ignored('backends/guest/project'));
    return project;
  }
  /* writes the files, adds the project to the program, and opens in it what the guest sees first */
  private async make(opens: { documentId: string; expandedIds: readonly string[] }): Promise<void> {
    const folder = await this.sync();
    const added = await this.server.backend.call(Projects.method.add, { folder: `${folder}/${FOLDER}`, root: '' });
    this.id = added.project?.id ?? '';
    await this.server.backend.call(Workbench.method.write, {
      projectId: this.id,
      workbench: create(WorkbenchSnapshotSchema, {
        selectedId: opens.documentId,
        documentId: opens.documentId,
        tabIds: [opens.documentId],
        expandedIds: [...opens.expandedIds],
      }),
    });
  }
  /** settles once the project is there; its documents are written into it as they come */
  get ready(): Promise<void> {
    return this.made.then(() => undefined);
  }
  /* runs after everything that was asked before it; what fails does not hold up what comes after */
  private next<T>(run: () => Promise<T>): Promise<T> {
    const done = this.queue.then(run);
    this.queue = done.catch(ignored('backends/guest/project'));
    return done;
  }

  get items(): readonly Held[] {
    return this.held;
  }
  item(id: string): Held | undefined {
    return this.held.find(one => one.id === id);
  }
  /** true for an item that holds items: of a kind that does, or with items in it */
  holds(id: string): boolean {
    const one = this.item(id);
    return !!one && (isLevel(one.kind) || this.held.some(other => other.parent === id));
  }

  /** The items as the host has them now. */
  set(items: readonly Held[]): Promise<void> {
    this.held = items;
    return this.next(() => this.sync()).then(() => undefined);
  }

  /* Writes what differs of the project's files from what was written of them: the .adp of every level, a document's
     file once, when its item is new (what it holds after that is written through the program), and what an .adp of
     its own says of its item when that changed. What is of no item any more is taken away. */
  private async sync(): Promise<string> {
    const KINDS = kindsNow();
    /* an item of a kind the files cannot keep by itself, and what such an item holds, is left out */
    const kept = this.held.filter(
      one => KINDS.has(one.kind) && !present(KINDS.get(one.kind), 'KINDS.get(one.kind)').storedInside,
    );
    const ids = new Set(kept.map(one => one.id));
    const root = kept.find(one => !one.parent || !ids.has(one.parent));
    if (!root) {
      return this.server.files([]);
    }
    const paths = new Map<string, string>();
    const folders = new Set<string>();
    const given = (one: Held, path: string): Given => {
      const kind = present(KINDS.get(one.kind), 'KINDS.get(one.kind)');
      paths.set(one.id, path);
      if (asFolder(kind)) {
        folders.add(path);
      }
      const children = kept.filter(other => other.parent === one.id && other.id !== one.id);
      return {
        id: one.id,
        name: one.name,
        kind: one.kind,
        ...(one.icon ? { icon: one.icon } : {}),
        ...(one.colour ? { colour: one.colour } : {}),
        ...(one.tools?.length ? { tools: one.tools } : {}),
        document: starterOf(one.kind, one.name) ?? '',
        canvas: this.canvases.get(one.id) ?? [],
        children: children.map(child => {
          const of = present(KINDS.get(child.kind), 'KINDS.get(child.kind)');
          const disk = asFolder(of) ? child.id : child.id + (of.storedSuffix || endingOf(child.name));
          return { ...given(child, `${path}/${disk}`), disk };
        }),
      };
    };
    const part = partOf(given(root, FOLDER), '', KINDS);
    const files = new Map([...writeProject(part)].map(([path, text]) => [path ? `${FOLDER}/${path}` : FOLDER, text]));
    const changes: Array<[string, string | null]> = [];
    /* what is gone: a folder with all it holds, and a file that is in no folder that went */
    const gone = [...this.folders].filter(folder => !folders.has(folder));
    for (const folder of gone) {
      changes.push([folder, null]);
    }
    for (const path of this.written.keys()) {
      if (!files.has(path)) {
        this.written.delete(path);
        if (!gone.some(folder => path.startsWith(folder + '/'))) {
          changes.push([path, null]);
        }
      }
    }
    const itemAt = new Map([...paths].map(([id, path]) => [path, id]));
    for (const [path, text] of files) {
      const was = this.written.get(path);
      if (isSettings(path)) {
        if (was !== text) {
          changes.push([path, text]);
        }
        this.written.set(path, text);
        continue;
      }
      /* a file of an item: what an .adp of its own says of the item, which is nothing for any other file */
      const one = this.item(itemAt.get(path) ?? '');
      const says = one && path.endsWith(SETTINGS_FILE) ? JSON.stringify([one.name, one.icon, one.colour]) : '';
      if (was === undefined) {
        changes.push([path, text]);
      } else if (was !== says && one) {
        const [now] = await this.server.read([path]);
        const kind = present(KINDS.get(one.kind), 'KINDS.get(one.kind)').type;
        changes.push([
          path,
          stampDocument(now ?? text, { id: one.id, name: one.name, kind, icon: one.icon, colour: one.colour }),
        ]);
        this.versions.delete(one.id);
      }
      this.written.set(path, says);
    }
    this.folders = folders;
    this.paths = paths;
    return this.server.files(changes);
  }

  /** Writes a document as its page reads it, through the program: on the file as it is now, as no step of a history. */
  write(id: string, text: string, options?: CallOptions): Promise<Written> {
    return this.next(async () => {
      const put = async (): Promise<Written> => {
        const base =
          this.versions.get(id) ??
          (await this.server.backend.call(Content.method.read, { projectId: this.id, itemId: id })).version;
        return this.server.backend.call(
          Content.method.write,
          { projectId: this.id, itemId: id, text, baseVersion: base, collaborated: true },
          options,
        );
      };
      const answer = await this.once(id, put).catch((error: unknown) => {
        /* the file is another by now, as right after it was written again for an item that was renamed */
        if (!(error instanceof Refused) || error.code !== 'conflict') {
          throw error;
        }
        this.versions.delete(id);
        return put();
      });
      this.versions.set(id, answer.version);
      this.texts.set(id, text);
      let at = this.textsAt.get(id);
      if (!at) {
        at = new Map();
        this.textsAt.set(id, at);
      }
      at.set(answer.version, text);
      while (at.size > KEPT_VERSIONS) {
        at.delete(present(at.keys().next().value, 'at.keys().next().value'));
      }
      return answer;
    });
  }
  /* Writes a document of an item that may have come just now: the files it is made of are written, and the program reads
     them a moment later. Until then it knows no such item, and is asked again. */
  private async once<T>(id: string, put: () => Promise<T>): Promise<T> {
    for (let tries = 0; ; tries++) {
      try {
        return await put();
      } catch (error) {
        if (!(error instanceof Refused) || error.code !== 'gone' || !this.item(id) || tries >= COMES_TRIES) {
          throw error;
        }
        await new Promise<void>(done => setTimeout(done, COMES_MS));
      }
    }
  }
  /** the text a document was last written as, where it was */
  text(id: string): string | undefined {
    return this.texts.get(id);
  }
  /** The text a page changed: the one written here as the version it wrote on. What the host changed meanwhile may be
      written here after the page showed the document, or be on its way here still while the page writes, so the
      collaboration's document is not what the page changed. Undefined where that version is not kept. */
  textBefore(id: string, version: string | undefined): string | undefined {
    return version ? this.textsAt.get(id)?.get(version) : undefined;
  }

  /** The canvas of a level as the host has it: where each card is, its arrows and its notes. What this guest placed
      for itself there is let go: a card it moved is where the host put it. */
  canvas(id: string, canvas: CanvasDocument): Promise<void> {
    const here = new Set(this.held.filter(one => one.parent === id).map(one => one.id));
    const lines = linesOf(canvas, here);
    if (JSON.stringify(lines) === JSON.stringify(this.canvases.get(id) ?? []) && !this.placed.has(id)) {
      return Promise.resolve();
    }
    this.canvases.set(id, lines);
    this.syncing ??= this.next(() => {
      this.syncing = undefined;
      return this.sync();
    });
    const written = this.syncing;
    return this.next(async () => {
      await written;
      const path = this.paths.get(id);
      if (path && this.placed.delete(id)) {
        await this.server.files([[`${path}/${USER_SETTINGS_FILE}`, null]]);
      }
    });
  }
  /** says that this guest changed the canvas of a level itself */
  touched(id: string): void {
    this.placed.add(id);
  }
  /** The canvas of a level as its files hold it now: a card where this guest placed it for itself, else where it is
      for everybody. */
  canvasNow(id: string): Promise<CanvasDocument> {
    return this.next(async () => {
      const path = this.paths.get(id) ?? '';
      const [shared, own] = leading(
        await this.server.read([`${path}/${SETTINGS_FILE}`, `${path}/${USER_SETTINGS_FILE}`]),
        2,
      );
      const read = readSettings(shared ?? '');
      const lines = 'settings' in read ? read.settings.canvas : [];
      const user = own === null ? undefined : readUserSettings(own);
      const mine = new Map<string, PlaceLine>(
        (user && 'settings' in user ? user.settings.canvas : []).map(place => [place.place, place]),
      );
      const here = this.held.filter(one => one.parent === id).map(one => one.id);
      const places = new Map(lines.filter(isPlace).map(place => [place.place, place]));
      return {
        places: here.flatMap(item => {
          const place = mine.get(item) ?? places.get(item);
          return place ? [{ item, x: Math.round(place.x), y: Math.round(place.y) }] : [];
        }),
        flows: lines.filter(isFlow).map(flow => [flow.from, flow.to] as [string, string]),
        notes: lines.filter(isNote).map(note => ({
          id: note.note,
          ...(note.of ? { of: note.of } : {}),
          x: note.box.x,
          y: note.box.y,
          width: note.box.width,
          height: note.box.height,
          colour: note.colour,
          text: note.text,
          author: note.by,
          addedAt: note.at,
        })),
      };
    });
  }

  /** Takes the project's files away: nothing of what was shared stays in the worker. */
  forget(): Promise<void> {
    this.held = [];
    this.canvases.clear();
    this.texts.clear();
    this.versions.clear();
    return this.next(async () => {
      this.written.clear();
      this.folders = new Set();
      await this.server.files([[FOLDER, null]]);
    });
  }
}
