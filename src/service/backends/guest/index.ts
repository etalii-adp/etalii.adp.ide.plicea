/* The backend of the shared view (spec 102, research R7, FR-010 to FR-013, FR-045): a world in the guest's page that
   holds one project of the path to the shared drawing and the drawing alone, as the host sent it. Nothing of it is
   read from the host's computer and nothing is kept: the page draws it through the stores as the IDE draws any
   project. A write of the drawing is answered at once and goes to the host as a change; what the host sends is
   written into the world; Undo and Redo are the host's, of this guest's own steps; every other command is refused. */
import {
  clone,
  create,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { methodName, Refused, type CallOptions } from '../../../storage/backend';
import { CHANGES } from '../../../storage/changes';
import {
  Content,
  ContentChangesSchema,
  DocumentSchema,
  type Document,
} from '../../../storage/gen/adp/storage/v1/content_pb';
import { RefKind } from '../../../storage/gen/adp/storage/v1/git_pb';
import { HistorySnapshotSchema } from '../../../storage/gen/adp/storage/v1/history_pb';
import type { Item, ItemSchema } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { gitHashOf, shortGuidOf } from '../../../storage/ids';
import type { DocumentIdentity } from '../../disk/identity';
import type { SharedForm } from '../../../storage/collaborate/forms';
import type { Shared } from '../../../storage/collaborate/patch';
import type { Crumb } from '../../../storage/collaborate/protocol';
import { InPage } from '../common/in-page';
import { makeWorld } from '../common/server';
import type { Call, World } from '../common/server/core';
import { plainFile } from '../common/server/files';
import { documentOf } from '../common/server/project';
import type { Seed } from '../common/server/seed';
import { keepDocument } from '../common/server/solution';

/* what refuses everything a guest's page may not do */
export const ONLY_DRAWN = 'A shared drawing can only be drawn on.';
/* why a guest that may only look does not change the drawing (FR-031) */
export const ONLY_LOOKED_AT = 'You can look at this drawing; the host decides who draws on it.';
/* what a guest's page may ask: what it reads to draw the drawing, its own layout, the drawing's writes, and Undo */
export const ALLOWED = new Set([
  'Agent.Read',
  'Catalogue.Read',
  'Catalogue.ReadIcons',
  'Identity.Read',
  'Identity.SetSettings',
  'Projects.Read',
  'Projects.Open',
  'Solution.Read',
  'Solution.Expand',
  'Solution.Collapse',
  'Solution.Reveal',
  'Solution.Find',
  'Levels.Read',
  'Levels.SetView',
  'Content.Read',
  'Content.Write',
  'Content.WriteSeveral',
  'Git.Read',
  'History.Read',
  'History.Undo',
  'History.Redo',
  'Status.Read',
  'Workbench.Read',
  'Workbench.Write',
]);

/* what the guest's page hands its backend: where a change and an Undo of the guest go */
export interface GuestPort {
  /* the document as the guest's page changed it, as the page holds it */
  changed(after: unknown, label: string): void;
  undo(redo: boolean): void;
}

/* what the host's welcome brings: the document as its objects, what identifies it, the path to it, and how it is
   shared */
export interface Welcomed {
  identity: DocumentIdentity;
  drawing: Shared;
  trail: readonly Crumb[];
  form: SharedForm;
}

export const PROJECT = shortGuidOf('project/shared');
const FIRST = gitHashOf('shared/first');
/* the call the host's changes are told under: no page made it */
export const HOST_CALL: Call = { id: 'host', user: '' };

/* a seed of one project of items: its name, the items, what the workbench opens with, and the text of a document */
export function seedWith(
  name: string,
  items: (world: World) => MessageInitShape<typeof ItemSchema>[],
  workbench: { documentId: string; expandedIds: string[] },
  document: (item: Item) => string,
): Seed {
  return {
    version: 'shared-1',
    workspace: '',
    user: { id: shortGuidOf('user/guest'), name: 'Guest', email: '', initials: 'G' },
    password: '',
    answerMs: 0,
    providers: [],
    projects: [
      {
        id: PROJECT,
        name,
        initials: 'SD',
        colour: 'blue',
        path: '',
        branch: 'main',
        about: 'A shared drawing',
        opened: 'Now',
      },
    ],
    lastOpenedId: PROJECT,
    examples: [],
    project: (_about, world) => {
      const made = items(world);
      return {
        solution: { revision: 1, rootId: made[0]?.id ?? '', path: '', items: made },
        levels: { revision: 1 },
        git: {
          revision: 1,
          people: [],
          changelists: [{ ...CHANGES, active: true }],
          roots: [
            {
              branch: 'main',
              upstream: '',
              fetched: '',
              refs: [{ name: 'main', label: 'main', kind: RefKind.LOCAL, hash: FIRST }],
            },
          ],
        },
        log: [],
        status: { revision: 1 },
        workbench: {
          selectedId: workbench.documentId,
          documentId: workbench.documentId,
          tabIds: [workbench.documentId],
          expandedIds: workbench.expandedIds,
        },
        contentRevision: 1,
      };
    },
    document: (_state, item) => document(item),
    file: (state, owner, path, world) => plainFile(world, state, owner, path),
    suggestedLink: { repository: '', name: '', refs: [] },
    repository: () => ({ icon: '', refs: ['main'], items: [] }),
    sinceFetch: '',
    environment: '',
  };
}

/* a seed of one project: the path to the drawing, each a level that holds the next, and the drawing */
function seedOf(welcomed: Welcomed): Seed {
  const { trail, identity } = welcomed;
  const ids = trail.map((_, at) => (at === trail.length - 1 ? identity.id : shortGuidOf(`shared/${at}`)));
  const items = trail.map((crumb, at) => ({
    id: ids[at],
    name: crumb.name,
    kind: crumb.kind,
    ...(crumb.icon ? { icon: crumb.icon } : {}),
    ...(crumb.colour ? { colour: crumb.colour } : {}),
    ...(at ? { parentId: ids[at - 1] } : {}),
    ...(at < trail.length - 1
      ? { container: true, accepts: [trail[at + 1].kind], children: [ids[at + 1]], childCount: 1 }
      : {}),
    entered: true,
  }));
  const text = welcomed.form.pageText(identity, welcomed.drawing);
  return seedWith(
    trail[0]?.name ?? identity.name,
    () => items,
    { documentId: identity.id, expandedIds: ids.slice(0, -1) },
    item => (item.id === identity.id ? text : ''),
  );
}

export class GuestBackend extends InPage {
  /* the labels of this guest's own Undo and Redo, as the host last said them */
  private labels = { undo: '', redo: '' };
  private historyRevision = 1;
  /* whether this guest may only look, as the host last said (FR-031) */
  private looking = false;

  constructor(
    private readonly welcomed: Welcomed,
    private readonly port: GuestPort,
  ) {
    super('guest', makeWorld(seedOf(welcomed)));
  }

  get projectId(): string {
    return PROJECT;
  }
  get documentId(): string {
    return this.welcomed.identity.id;
  }

  override async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    /* the service and the method, as Content.Write */
    const name = methodName(method).split('.').at(-1)!.replace('/', '.');
    if (!ALLOWED.has(name)) throw new Refused('read-only', ONLY_DRAWN);
    if (name === 'History.Undo' || name === 'History.Redo') {
      /* carried out at the host, of this guest's own steps; what changed arrives from there */
      this.port.undo(name === 'History.Redo');
      return create(method.output, {} as MessageInitShape<O>);
    }
    if (name === 'History.Read') return create(method.output, this.history() as unknown as MessageInitShape<O>);
    if (name === 'Content.Write' || name === 'Content.WriteSeveral') {
      const several = name === 'Content.WriteSeveral';
      const asked = request as {
        itemId?: string;
        text?: string;
        label?: string;
        documents?: { itemId?: string; text?: string }[];
      };
      if (this.looking) throw new Refused('read-only', ONLY_LOOKED_AT);
      const documents = several ? (asked.documents ?? []) : [asked];
      if (documents.length !== 1 || documents[0].itemId !== this.documentId) throw new Refused('read-only', ONLY_DRAWN);
      const read = this.welcomed.form.pageDoc(documents[0].text ?? '');
      if ('error' in read) throw new Refused('invalid', read.error);
      /* kept here as a write for the collaboration, no step of a history: the steps are the host's */
      const one = documents[0] as { itemId: string; text: string; baseRevision?: number };
      const answer = await super.call(
        Content.method.write,
        {
          projectId: (request as { projectId?: string }).projectId ?? '',
          itemId: one.itemId,
          text: one.text,
          baseRevision: one.baseRevision ?? 0,
          collaborated: true,
        },
        options,
      );
      this.port.changed(read.doc, (several && asked.label) || 'Change');
      return create(method.output, (several ? { versions: [''] } : answer) as unknown as MessageInitShape<O>);
    }
    const answer = await super.call(method, request, options);
    return name === 'Content.Read'
      ? (this.marked(answer as unknown as Document) as unknown as MessageShape<O>)
      : answer;
  }
  /* a document as this guest is shown it: one it only looks at is not written */
  private marked(doc: Document): Document {
    if (!this.looking || doc.itemId !== this.documentId) return doc;
    const told = clone(DocumentSchema, doc);
    told.readOnly = true;
    told.editable = false;
    told.notWritten = ONLY_LOOKED_AT;
    /* a document is said to be not written only where it was read in a version */
    told.version ||= `shared-${told.revision}`;
    return told;
  }
  /* the host gave this guest another access: the drawing is shown again, written or looked at */
  access(access: 'edit' | 'look' | 'host'): void {
    const looking = access === 'look';
    if (looking === this.looking) return;
    this.looking = looking;
    this.emitShown();
  }

  /* the drawing as the host has it now, with what this guest changed and the host did not carry out yet */
  shown(drawing: Shared): void {
    const state = this.world.project(PROJECT);
    const text = this.welcomed.form.pageText(this.welcomed.identity, drawing);
    if (state.documents.get(this.documentId)?.text === text) return;
    keepDocument(state, this.documentId, text);
    this.emitShown();
  }
  private emitShown(): void {
    const state = this.world.project(PROJECT);
    const item = state.items.get(this.documentId);
    if (!item) return;
    state.kept.contentRevision++;
    this.world.server.emit('Content', PROJECT, state.kept.contentRevision, HOST_CALL, ContentChangesSchema, {
      written: [this.marked(documentOf(this.world, state, item))],
      stale: [],
      allStale: false,
    });
  }

  /* the labels of this guest's own Undo and Redo, as the host says them */
  told(labels: { undo: string; redo: string }): void {
    this.labels = labels;
    this.historyRevision++;
    this.world.server.emit('History', PROJECT, this.historyRevision, HOST_CALL, HistorySnapshotSchema, this.history());
  }
  private history() {
    return { revision: this.historyRevision, entries: [], undoLabel: this.labels.undo, redoLabel: this.labels.redo };
  }

  /* forgets the drawing: nothing of it stays in the page once the guest left (FR-013) */
  forget(): void {
    const state = this.world.project(PROJECT);
    keepDocument(state, this.documentId, '');
    state.documents.clear();
    state.kept.documents = [];
  }
}
