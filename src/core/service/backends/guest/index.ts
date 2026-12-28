/* The backend of the shared view (spec 102, research R7, FR-010 to FR-013, FR-045; spec 109, research R10): a project
   in a worker of the guest's page that holds the path to the shared drawing and the drawing alone, as the host sent
   it. Nothing of it is read from the host's computer and nothing is kept: the page draws it through the stores as the
   IDE draws any project. A write of the drawing is written there and goes to the host as a change; what the host
   sends is written there too; Undo and Redo are the host's, of this guest's own steps; every other command is
   refused. */
import {
  create,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Refused, type CallOptions } from '../../../storage/backend';
import { ignored } from '../../../log';
import { shortGuidOf } from '../../../storage/ids';
import type { DocumentIdentity } from '../../../platform/adp-file';
import type { SharedForm } from '../../../platform/service/sharing';
import type { Shared } from '../../../platform/service/sharing';
import type { Crumb } from '../../../storage/collaborate/protocol';
import { GuestProject, type GuestServer, type Held } from './project';
import { ALLOWED, GuestWire, HOST_ANSWERS, type HostAsked, ONLY_DRAWN, ONLY_LOOKED_AT } from './wire';
import { knownAs } from '../../../platform/fields';
import { nth } from '../../../platform/present';

export { ALLOWED, ONLY_DRAWN, ONLY_LOOKED_AT } from './wire';
export type { GuestServer } from './project';

/* what the guest's page hands its backend: where a change and an Undo of the guest go */
export interface GuestPort {
  /* the document as the guest's page changed it, as the page holds it, and the document the page changed where that
     is not the last one written for it (GuestCollaboration.changed) */
  changed: (after: unknown, label: string, from?: unknown) => void;
  undo: (redo: boolean) => void;
  /* asks the host for what the document shows and does not hold; a page that asks nothing has none */
  ask?: (name: string, args: string) => Promise<string>;
}

/* what the host's welcome brings: the document as its objects, what identifies it, the path to it, and how it is
   shared */
export interface Welcomed {
  identity: DocumentIdentity;
  drawing: Shared;
  trail: readonly Crumb[];
  form: SharedForm;
}

/* the path to the drawing, each a level that holds the next, and the drawing */
function itemsOf(welcomed: Welcomed): Held[] {
  const { trail, identity } = welcomed;
  const ids = trail.map((_, at) => (at === trail.length - 1 ? identity.id : shortGuidOf(`shared/${at}`)));
  return trail.map((crumb, at) => ({
    id: nth(ids, at),
    name: crumb.name,
    kind: crumb.kind,
    ...(crumb.icon ? { icon: crumb.icon } : {}),
    ...(crumb.colour ? { colour: crumb.colour } : {}),
    ...(at ? { parent: ids[at - 1] } : {}),
  }));
}

/* The backend of a guest of a shared project: its calls go to the host, which carries them out and answers. */
export class GuestBackend extends GuestWire {
  /* the labels of this guest's own Undo and Redo, as the host last said them */
  private said = { undo: '', redo: '' };

  private readonly welcomed: Welcomed;
  private readonly port: GuestPort;

  private constructor(welcomed: Welcomed, port: GuestPort, server: GuestServer) {
    const items = itemsOf(welcomed);
    super(
      server,
      GuestProject.open(server, items, {
        documentId: welcomed.identity.id,
        expandedIds: items.slice(0, -1).map(one => one.id),
      }),
    );
    this.welcomed = welcomed;
    this.port = port;
  }
  /** The backend of a guest that was let in, whose project holds the drawing as the host sent it. */
  static open(welcomed: Welcomed, port: GuestPort, server: GuestServer): GuestBackend {
    const backend = new GuestBackend(welcomed, port, server);
    backend.project
      .write(backend.documentId, welcomed.form.pageText(welcomed.identity, welcomed.drawing))
      .catch(ignored('backends/guest'));
    return backend;
  }

  get documentId(): string {
    return this.welcomed.identity.id;
  }
  protected shared(itemId: string): boolean {
    return itemId === this.documentId;
  }
  protected override looksAt(): boolean {
    return this.looking || !!this.welcomed.form.lookedAt;
  }
  protected askHost(name: string, args: string): Promise<string> {
    return this.port.ask?.(name, args) ?? Promise.reject(new Error(ONLY_DRAWN));
  }
  protected labels(): { undo: string; redo: string } {
    return this.said;
  }

  protected async answer<I extends DescMessage, O extends DescMessage>(
    name: string,
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    if (!ALLOWED.has(name)) {
      throw new Refused('read-only', ONLY_DRAWN);
    }
    if (HOST_ANSWERS.has(name)) {
      return this.fromHost(name, method.output, request as HostAsked);
    }
    if (name === 'History.Undo' || name === 'History.Redo') {
      /* carried out at the host, of this guest's own steps; what changed arrives from there */
      this.port.undo(name === 'History.Redo');
      return create(method.output);
    }
    if (name === 'Content.Write' || name === 'Content.WriteSeveral') {
      const several = name === 'Content.WriteSeveral';
      const asked = request as {
        itemId?: string;
        text?: string;
        label?: string;
        baseVersion?: string;
        documents?: Array<{ itemId?: string; text?: string; baseVersion?: string }>;
      };
      if (this.looksAt()) {
        throw new Refused('read-only', ONLY_LOOKED_AT);
      }
      const documents = several ? (asked.documents ?? []) : [asked];
      if (documents.length !== 1 || nth(documents, 0).itemId !== this.documentId) {
        throw new Refused('read-only', ONLY_DRAWN);
      }
      const read = this.welcomed.form.pageDoc(nth(documents, 0).text ?? '');
      if ('error' in read) {
        throw new Refused('invalid', read.error);
      }
      /* the text the page changed, which what the host changed meanwhile is not in yet */
      const before = this.project.textBefore(this.documentId, nth(documents, 0).baseVersion);
      const from = before === undefined ? undefined : this.welcomed.form.pageDoc(before);
      /* written here as a write for the collaboration, no step of a history: the steps are the host's */
      const answer = await this.project.write(this.documentId, nth(documents, 0).text ?? '', options);
      this.port.changed(
        read.doc,
        (several && asked.label) || 'Change',
        from === undefined || 'error' in from ? undefined : from.doc,
      );
      return create(
        method.output,
        knownAs<MessageInitShape<O> & object>(several ? { versions: [answer.version] } : answer),
      );
    }
    return this.asked(method, request, options);
  }

  /* the host gave this guest another access: the drawing is shown again, written or looked at */
  access(access: 'edit' | 'look' | 'host'): void {
    const looking = access === 'look';
    if (looking === this.looking) {
      return;
    }
    this.looking = looking;
    void this.ready.then(() => {
      this.stale([this.documentId]);
    });
  }

  /* the drawing as the host has it now, with what this guest changed and the host did not carry out yet */
  shown(drawing: Shared): void {
    const text = this.welcomed.form.pageText(this.welcomed.identity, drawing);
    if (this.project.text(this.documentId) === text) {
      return;
    }
    this.project.write(this.documentId, text).catch(ignored('backends/guest'));
  }

  /* the labels of this guest's own Undo and Redo, as the host says them */
  told(labels: { undo: string; redo: string }): void {
    this.said = labels;
    void this.ready.then(() => {
      this.tellHistory();
    });
  }
}
