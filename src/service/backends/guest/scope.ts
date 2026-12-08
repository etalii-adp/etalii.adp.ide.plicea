/* The backend of the shared view where a hierarchy is shared (Collaborate on an area or a group, Peter 2026-12-07): a
   world in the guest's page that holds the items the host shares, the items above them, which the guest cannot open,
   and the documents of the shared items as the host sent them, the canvas of an area or a group among them. Nothing
   of it is read from the host's computer and nothing is kept. A write of a document, or of a canvas through the
   levels, is answered at once and goes to the host as a change of that document; what the host sends is written into
   the world; Undo and Redo are the host's, of this guest's own steps of the document that shows; every other command
   is refused. */
import {
  clone,
  create,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { methodName, Refused, type CallOptions } from '../../../storage/backend';
import {
  Content,
  ContentChangesSchema,
  DocumentSchema,
  type Document,
} from '../../../storage/gen/adp/storage/v1/content_pb';
import { HistorySnapshotSchema } from '../../../storage/gen/adp/storage/v1/history_pb';
import { NoteSchema, PlaceSchema } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { FlowSchema, ItemSchema, type Item } from '../../../storage/gen/adp/storage/v1/solution_pb';
import type { DocumentIdentity } from '../../disk/identity';
import type { SharedForm } from '../../../storage/collaborate/forms';
import type { Shared } from '../../../storage/collaborate/patch';
import type { SharedItem } from '../../../storage/collaborate/protocol';
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import { InPage } from '../common/in-page';
import { makeWorld } from '../common/server';
import type { ProjectState, World } from '../common/server/core';
import { tellSolution } from '../common/server/open-levels';
import { documentOf, levelOf, tellLevels } from '../common/server/project';
import { keepDocument } from '../common/server/solution';
import { ALLOWED, HOST_CALL, ONLY_DRAWN, ONLY_LOOKED_AT, PROJECT, seedWith } from '.';

/* what a guest's page writes the canvas of a level with, and what each is called as a change */
const CANVAS_WRITES: Record<string, string> = {
  'Levels.SetLayout': 'Move',
  'Levels.ResetLayout': 'Move',
  'Levels.SetFlow': 'Change an arrow',
  'Levels.AddNote': 'Add a note',
  'Levels.ChangeNote': 'Change a note',
  'Levels.RemoveNote': 'Delete a note',
};
/* how long a document that is opened is waited for, where it has not arrived yet */
const ARRIVES_MS = 15_000;

/* where a change and an Undo of the guest go: each of one document of the hierarchy, by the id of its item */
export interface ScopePort {
  changed(after: unknown, label: string, doc: string): void;
  undo(redo: boolean, doc: string): void;
}

/* whether an item holds items: one that has some here, or of a kind that holds items */
const holdsItems = (world: World, one: SharedItem, all: readonly SharedItem[]): boolean =>
  all.some(other => other.parent === one.id) || world.kinds.get(one.kind)?.tool === '';
/* an item of the hierarchy as the world holds it */
function itemOf(world: World, one: SharedItem, all: readonly SharedItem[]): MessageInitShape<typeof ItemSchema> {
  const children = all.filter(other => other.parent === one.id);
  return {
    id: one.id,
    name: one.name,
    kind: one.kind,
    ...(one.icon ? { icon: one.icon } : {}),
    ...(one.colour ? { colour: one.colour } : {}),
    ...(one.parent ? { parentId: one.parent } : {}),
    ...(holdsItems(world, one, all)
      ? {
          container: true,
          accepts: [],
          children: children.map(child => child.id),
          childCount: children.length,
        }
      : {}),
    entered: true,
  };
}

/* the canvas of a level as the world holds it: the place of each card, the arrows and the notes */
function canvasIn(state: ProjectState, item: Item): CanvasDocument {
  const level = levelOf(state, item.id);
  const own = new Map((level?.ownLayout ?? []).map(place => [place.itemId, place]));
  const shared = new Map((level?.layout ?? []).map(place => [place.itemId, place]));
  return {
    places: item.children.flatMap(id => {
      const place = own.get(id) ?? shared.get(id);
      return place ? [{ item: id, x: Math.round(place.x), y: Math.round(place.y) }] : [];
    }),
    flows: item.flows.map(flow => [flow.fromId, flow.toId] as [string, string]),
    notes: (level?.notes ?? []).map(note => ({
      id: note.id,
      x: note.box?.x ?? 0,
      y: note.box?.y ?? 0,
      width: note.box?.width ?? 0,
      height: note.box?.height ?? 0,
      colour: note.colour,
      text: note.text,
      author: note.author,
      addedAt: note.addedAt,
    })),
  };
}

export class ScopeGuestBackend extends InPage {
  /* the items as the host last sent them, by id */
  private shared = new Map<string, SharedItem>();
  /* the forms of the documents that arrived, by the id of their item */
  private readonly forms = new Map<string, SharedForm>();
  /* the labels of this guest's own Undo and Redo of each document, as the host last said them */
  private readonly labels = new Map<string, { undo: string; redo: string }>();
  private historyRevision = 1;
  private looking = false;
  /* the document the page shows, whose Undo and Redo the History offers */
  private current: string;
  /* The documents this guest changed while a document showed, the last last, and the ones whose change it took back:
     a page that changes another document than its own, as a map view that draws in the GeoJSON data of its layers,
     takes that change back with Undo while it shows. */
  private readonly changedWhile = new Map<string, string[]>();
  private readonly undoneWhile = new Map<string, string[]>();
  /* who waits for a document that has not arrived yet */
  private readonly waiting = new Map<string, (() => void)[]>();

  constructor(
    items: readonly SharedItem[],
    private readonly port: ScopePort,
  ) {
    const root = items.find(one => one.open)?.id ?? items[0]?.id ?? '';
    const above: string[] = [];
    for (let at = items.find(one => one.id === root)?.parent; at; at = items.find(one => one.id === at)?.parent)
      above.unshift(at);
    super(
      'guest',
      makeWorld(
        seedWith(
          items[0]?.name ?? 'Shared',
          world => items.map(one => itemOf(world, one, items)),
          { documentId: root, expandedIds: [...above, root] },
          () => '',
        ),
      ),
    );
    this.shared = new Map(items.map(one => [one.id, one]));
    this.current = root;
  }

  get projectId(): string {
    return PROJECT;
  }
  /* whether an item can be opened at this guest: one the host shares, and not one above it or between */
  opens(id: string): boolean {
    return this.shared.get(id)?.open ?? false;
  }
  private get project(): ProjectState {
    return this.world.project(PROJECT);
  }

  override async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    const name = methodName(method).split('.').at(-1)!.replace('/', '.');
    const asked = request as {
      itemId?: string;
      text?: string;
      label?: string;
      baseRevision?: number;
      documents?: { itemId?: string; text?: string; baseRevision?: number }[];
      workbench?: { documentId?: string };
    };
    const label = CANVAS_WRITES[name];
    if (label) return this.canvasWrite(method, request, options, asked.itemId ?? '', label);
    if (!ALLOWED.has(name)) throw new Refused('read-only', ONLY_DRAWN);
    if (name === 'History.Undo' || name === 'History.Redo') {
      this.takeBack(name === 'History.Redo');
      return create(method.output, {} as MessageInitShape<O>);
    }
    if (name === 'History.Read') return create(method.output, this.history() as unknown as MessageInitShape<O>);
    if (name === 'Workbench.Write') {
      const shows = asked.workbench?.documentId;
      if (shows && shows !== this.current) {
        this.current = shows;
        this.tellHistory();
      }
    }
    if (name === 'Content.Write' || name === 'Content.WriteSeveral') {
      const several = name === 'Content.WriteSeveral';
      const documents = several ? (asked.documents ?? []) : [asked];
      if (this.looking) throw new Refused('read-only', ONLY_LOOKED_AT);
      const one = documents[0];
      const form = one && this.forms.get(one.itemId ?? '');
      if (documents.length !== 1 || !form || this.project.items.get(one.itemId!)?.container)
        throw new Refused('read-only', ONLY_DRAWN);
      const read = form.pageDoc(one.text ?? '');
      if ('error' in read) throw new Refused('invalid', read.error);
      const answer = await super.call(
        Content.method.write,
        {
          projectId: PROJECT,
          itemId: one.itemId,
          text: one.text,
          baseRevision: one.baseRevision ?? 0,
          collaborated: true,
        },
        options,
      );
      this.port.changed(read.doc, (several && asked.label) || 'Change', one.itemId!);
      this.made(one.itemId!);
      return create(method.output, (several ? { versions: [''] } : answer) as unknown as MessageInitShape<O>);
    }
    if (name === 'Content.Read') await this.arrived(asked.itemId ?? '');
    const answer = await super.call(method, request, options);
    return name === 'Content.Read'
      ? (this.marked(answer as unknown as Document) as unknown as MessageShape<O>)
      : answer;
  }

  /* a change of the canvas of a level, as the page asks it of the levels: made here, and sent as the canvas after it */
  private async canvasWrite<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options: CallOptions | undefined,
    id: string,
    label: string,
  ): Promise<MessageShape<O>> {
    const item = this.project.items.get(id);
    if (!item?.container || !this.forms.has(id)) throw new Refused('read-only', ONLY_DRAWN);
    if (this.looking) throw new Refused('read-only', ONLY_LOOKED_AT);
    const answer = await super.call(method, request, options);
    this.port.changed(canvasIn(this.project, item), label, id);
    this.made(id);
    return answer;
  }

  /* waits for a document of the hierarchy that is opened before the host sent it */
  private arrived(id: string): Promise<void> {
    const item = this.project.items.get(id);
    if (!this.opens(id) || !item || item.container || this.forms.has(id)) return Promise.resolve();
    return new Promise(resolve => {
      const done = (): void => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, ARRIVES_MS);
      this.waiting.set(id, [...(this.waiting.get(id) ?? []), done]);
    });
  }

  /* a document as this guest is shown it: one it only looks at is not written */
  private marked(doc: Document): Document {
    if (!this.looking || !this.forms.has(doc.itemId)) return doc;
    const told = clone(DocumentSchema, doc);
    told.readOnly = true;
    told.editable = false;
    told.notWritten = ONLY_LOOKED_AT;
    told.version ||= `shared-${told.revision}`;
    return told;
  }
  /* the host gave this guest another access: every document is read again, written or looked at */
  access(access: 'edit' | 'look' | 'host'): void {
    const looking = access === 'look';
    if (looking === this.looking) return;
    this.looking = looking;
    const state = this.project;
    state.kept.contentRevision++;
    this.world.server.emit('Content', PROJECT, state.kept.contentRevision, HOST_CALL, ContentChangesSchema, {
      written: [],
      stale: [],
      allStale: true,
    });
  }

  /* a document as the host has it now, with what this guest changed and the host did not carry out yet */
  shown(drawing: Shared, identity: DocumentIdentity, form: SharedForm): void {
    const state = this.project;
    const item = state.items.get(identity.id);
    if (!item || !this.opens(item.id)) return;
    this.forms.set(item.id, form);
    if (item.container) this.canvasShown(state, item, form.docOf(drawing) as CanvasDocument);
    else {
      const text = form.pageText(identity, drawing);
      if (state.documents.get(item.id)?.text !== text) {
        keepDocument(state, item.id, text);
        state.kept.contentRevision++;
        this.world.server.emit('Content', PROJECT, state.kept.contentRevision, HOST_CALL, ContentChangesSchema, {
          written: [this.marked(documentOf(this.world, state, item))],
          stale: [],
          allStale: false,
        });
      }
    }
    const waiting = this.waiting.get(item.id) ?? [];
    this.waiting.delete(item.id);
    for (const done of waiting) done();
  }
  /* the canvas of a level as the host has it: where each card is, its arrows and its notes */
  private canvasShown(state: ProjectState, item: Item, canvas: CanvasDocument): void {
    /* a card this page moved itself is where the host put it, which is a whole place */
    if (!levelOf(state, item.id)?.ownLayout.length && JSON.stringify(canvasIn(state, item)) === JSON.stringify(canvas))
      return;
    const level = levelOf(state, item.id, true)!;
    const here = new Set(item.children);
    level.layout = canvas.places
      .filter(place => here.has(place.item))
      .map(place => create(PlaceSchema, { itemId: place.item, x: place.x, y: place.y }));
    level.ownLayout = [];
    level.notes = canvas.notes.map(note =>
      create(NoteSchema, {
        id: note.id,
        box: { x: note.x, y: note.y, width: note.width, height: note.height },
        colour: note.colour,
        text: note.text,
        author: note.author,
        addedAt: note.addedAt,
      }),
    );
    const flows = canvas.flows.filter(([from, to]) => here.has(from) && here.has(to));
    const pair = (from: string, to: string): string => `${from}>${to}`;
    if (
      flows.map(([from, to]) => pair(from, to)).join() !== item.flows.map(flow => pair(flow.fromId, flow.toId)).join()
    ) {
      item.flows = flows.map(([fromId, toId]) => create(FlowSchema, { fromId, toId }));
      tellSolution(this.world, state, HOST_CALL, [item]);
    }
    tellLevels(this.world, state, HOST_CALL);
  }

  /* The items as the host has them now: the ones that are new show, the ones that changed show as they are, and the
     ones that are gone are taken away, with their documents. */
  items(items: readonly SharedItem[]): void {
    const state = this.project;
    const solution = state.kept.solution!;
    const next = new Map(items.map(one => [one.id, itemOf(this.world, one, items)]));
    const gone = [...state.items.values()].filter(item => !next.has(item.id));
    const changed: Item[] = [];
    for (const item of gone) {
      state.items.delete(item.id);
      state.documents.delete(item.id);
      this.forms.delete(item.id);
      this.labels.delete(item.id);
    }
    if (gone.length) {
      const ids = new Set(gone.map(item => item.id));
      solution.items = solution.items.filter(item => !ids.has(item.id));
      state.kept.documents = [...state.documents.values()];
    }
    for (const [id, made] of next) {
      const now = create(ItemSchema, made);
      const was = state.items.get(id);
      if (!was) {
        state.items.set(id, now);
        solution.items.push(now);
        changed.push(now);
        continue;
      }
      now.flows = was.flows.filter(flow => now.children.includes(flow.fromId) && now.children.includes(flow.toId));
      const same = (one: Item): string =>
        JSON.stringify([
          one.name,
          one.kind,
          one.icon,
          one.colour,
          one.parentId,
          one.container,
          one.children,
          one.flows,
        ]);
      if (same(was) === same(now)) continue;
      Object.assign(was, {
        name: now.name,
        kind: now.kind,
        icon: now.icon,
        colour: now.colour,
        parentId: now.parentId,
        container: now.container,
        accepts: now.accepts,
        children: now.children,
        childCount: now.childCount,
        flows: now.flows,
      });
      changed.push(was);
    }
    this.shared = new Map(items.map(one => [one.id, one]));
    if (changed.length || gone.length) tellSolution(this.world, state, HOST_CALL, changed, gone);
  }

  /* the labels of this guest's own Undo and Redo of a document, as the host says them */
  told(doc: string, labels: { undo: string; redo: string }): void {
    this.labels.set(doc, labels);
    this.tellHistory();
  }

  private listOf(of: Map<string, string[]>): string[] {
    let list = of.get(this.current);
    if (!list) of.set(this.current, (list = []));
    return list;
  }
  /* this guest changed a document while the one that shows showed */
  private made(doc: string): void {
    const changed = this.listOf(this.changedWhile);
    changed.push(doc);
    if (changed.length > 200) changed.shift();
    this.undoneWhile.set(this.current, []);
  }
  /* the document whose change Undo (or Redo) takes back: the last one this guest changed while this one showed that
     the host still has a step of, or the one that shows */
  private target(redo: boolean): string {
    const list = this.listOf(redo ? this.undoneWhile : this.changedWhile);
    for (let at = list.length - 1; at >= 0; at--) {
      const labels = this.labels.get(list[at]);
      if (redo ? labels?.redo : labels?.undo) return list[at];
    }
    return this.current;
  }
  /* Undo or Redo, which the host carries out: the document it was of moves to the other list */
  private takeBack(redo: boolean): void {
    const doc = this.target(redo);
    const from = this.listOf(redo ? this.undoneWhile : this.changedWhile);
    const at = from.lastIndexOf(doc);
    if (at >= 0) {
      from.splice(at, 1);
      this.listOf(redo ? this.changedWhile : this.undoneWhile).push(doc);
    }
    this.port.undo(redo, doc);
  }
  private tellHistory(): void {
    this.historyRevision++;
    this.world.server.emit('History', PROJECT, this.historyRevision, HOST_CALL, HistorySnapshotSchema, this.history());
  }
  private history() {
    const [undo, redo] = [this.labels.get(this.target(false)), this.labels.get(this.target(true))];
    return { revision: this.historyRevision, entries: [], undoLabel: undo?.undo ?? '', redoLabel: redo?.redo ?? '' };
  }

  /* forgets the hierarchy: nothing of it stays in the page once the guest left */
  forget(): void {
    const state = this.project;
    state.documents.clear();
    state.kept.documents = [];
    this.forms.clear();
    for (const level of state.kept.levels?.levels ?? []) {
      level.notes = [];
      level.layout = [];
      level.ownLayout = [];
    }
  }
}
