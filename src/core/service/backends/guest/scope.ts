/* The backend of the shared view where a hierarchy is shared (Collaborate on an area or a group, Peter 2026-12-07;
   etalii.adp spec 109, research R10): a project in a worker of the guest's page that holds the items the host shares,
   the items above them, which the guest cannot open, and the documents of the shared items as the host sent them, the
   canvas of an area or a group among them. Nothing of it is read from the host's computer and nothing is kept. A
   write of a document, or of a canvas through the levels, is written there and goes to the host as a change of that
   document; what the host sends is written there too; Undo and Redo are the host's, of this guest's own steps of the
   document that shows; every other command is refused. */
import {
  create,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Refused, type CallOptions } from '../../../storage/backend';
import { ignored } from '../../../log';
import type { DocumentIdentity } from '../../../platform/adp-file';
import type { SharedForm } from '../../../platform/service/sharing';
import type { Shared } from '../../../platform/service/sharing';
import type { SharedItem } from '../../../storage/collaborate/protocol';
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import { GuestProject, isLevel, type GuestServer } from './project';
import { ALLOWED, GuestWire, HOST_ANSWERS, type HostAsked, ONLY_DRAWN, ONLY_LOOKED_AT } from './wire';
import { nth, present } from '../../../platform/present';
import { knownAs } from '../../../platform/fields';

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
  /* from: the document the page changed, where that is not the last one written for it (GuestCollaboration.changed) */
  changed: (after: unknown, label: string, doc: string, from?: unknown) => void;
  undo: (redo: boolean, doc: string) => void;
  /* asks the host for what a document shows and does not hold; a page that asks nothing has none */
  ask?: (name: string, args: string, doc: string) => Promise<string>;
}

/* the item that opens: the first the host shares, with the items above it */
function opensOf(items: readonly SharedItem[]): { documentId: string; expandedIds: string[] } {
  const root = items.find(one => one.open)?.id ?? items[0]?.id ?? '';
  const above: string[] = [];
  for (let at = items.find(one => one.id === root)?.parent; at; at = items.find(one => one.id === at)?.parent) {
    above.unshift(at);
  }
  return { documentId: root, expandedIds: [...above, root] };
}

/* The backend of a guest who was given a part of a project to share: the items, forms and documents the host sends. */
export class ScopeGuestBackend extends GuestWire {
  /* the items as the host last sent them, by id */
  private sharedItems = new Map<string, SharedItem>();
  /* the forms of the documents that arrived, by the id of their item */
  private readonly forms = new Map<string, SharedForm>();
  /* the documents that are written here */
  private readonly here = new Set<string>();
  /* the labels of this guest's own Undo and Redo of each document, as the host last said them */
  private readonly said = new Map<string, { undo: string; redo: string }>();
  /* the document the page shows, whose Undo and Redo the History offers */
  private current: string;
  /* The documents this guest changed while a document showed, the last last, and the ones whose change it took back:
     a page that changes another document than its own, as a map view that draws in the GeoJSON data of its layers,
     takes that change back with Undo while it shows. */
  private readonly changedWhile = new Map<string, string[]>();
  private readonly undoneWhile = new Map<string, string[]>();
  /* who waits for a document that has not arrived yet */
  private readonly waiting = new Map<string, Array<() => void>>();

  private readonly port: ScopePort;

  constructor(items: readonly SharedItem[], port: ScopePort, server: GuestServer) {
    const opens = opensOf(items);
    super(server, GuestProject.open(server, items, opens));
    this.port = port;

    this.sharedItems = new Map(items.map(one => [one.id, one]));
    this.current = opens.documentId;
  }

  /* whether an item can be opened at this guest: one the host shares, and not one above it or between */
  opens(id: string): boolean {
    return this.sharedItems.get(id)?.open ?? false;
  }
  protected shared(itemId: string): boolean {
    return this.forms.has(itemId);
  }
  protected override looksAt(itemId: string): boolean {
    return this.looking || !!this.forms.get(itemId)?.lookedAt;
  }
  protected askHost(name: string, args: string, itemId: string): Promise<string> {
    return this.port.ask?.(name, args, itemId) ?? Promise.reject(new Error(ONLY_DRAWN));
  }
  protected labels(): { undo: string; redo: string } {
    const [undo, redo] = [this.said.get(this.target(false)), this.said.get(this.target(true))];
    return { undo: undo?.undo ?? '', redo: redo?.redo ?? '' };
  }

  protected async answer<I extends DescMessage, O extends DescMessage>(
    name: string,
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    const asked = request as {
      itemId?: string;
      text?: string;
      label?: string;
      baseVersion?: string;
      documents?: Array<{ itemId?: string; text?: string; baseVersion?: string }>;
      workbench?: { documentId?: string };
    };
    const label = CANVAS_WRITES[name];
    if (label) {
      return this.canvasWrite(method, request, options, asked.itemId ?? '', label);
    }
    if (!ALLOWED.has(name)) {
      throw new Refused('read-only', ONLY_DRAWN);
    }
    if (HOST_ANSWERS.has(name)) {
      return this.fromHost(name, method.output, request as HostAsked);
    }
    if (name === 'History.Undo' || name === 'History.Redo') {
      this.takeBack(name === 'History.Redo');
      return create(method.output);
    }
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
      if (this.looking) {
        throw new Refused('read-only', ONLY_LOOKED_AT);
      }
      const one = documents[0];
      const form = one && this.forms.get(one.itemId ?? '');
      if (documents.length !== 1 || !form || form.canvas) {
        throw new Refused('read-only', ONLY_DRAWN);
      }
      if (form.lookedAt) {
        throw new Refused('read-only', ONLY_LOOKED_AT);
      }
      const read = form.pageDoc(one.text ?? '');
      if ('error' in read) {
        throw new Refused('invalid', read.error);
      }
      /* the text the page changed, which what the host changed meanwhile is not in yet */
      const before = this.project.textBefore(present(one.itemId, 'one.itemId'), one.baseVersion);
      const from = before === undefined ? undefined : form.pageDoc(before);
      const answer = await this.project.write(present(one.itemId, 'one.itemId'), one.text ?? '', options);
      this.port.changed(
        read.doc,
        (several && asked.label) || 'Change',
        present(one.itemId, 'one.itemId'),
        from === undefined || 'error' in from ? undefined : from.doc,
      );
      this.made(present(one.itemId, 'one.itemId'));
      return create(
        method.output,
        knownAs<MessageInitShape<O> & object>(several ? { versions: [answer.version] } : answer),
      );
    }
    if (name === 'Content.Read') {
      await this.arrived(asked.itemId ?? '');
    }
    return this.asked(method, request, options);
  }

  /* a change of the canvas of a level, as the page asks it of the levels: made here, and sent as the canvas after it */
  private async canvasWrite<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options: CallOptions | undefined,
    id: string,
    label: string,
  ): Promise<MessageShape<O>> {
    if (!this.project.holds(id) || !this.forms.has(id)) {
      throw new Refused('read-only', ONLY_DRAWN);
    }
    if (this.looking) {
      throw new Refused('read-only', ONLY_LOOKED_AT);
    }
    this.project.touched(id);
    const answer = await this.asked(method, request, options);
    this.port.changed(await this.project.canvasNow(id), label, id);
    this.made(id);
    return answer;
  }

  /* waits for a document of the hierarchy that is opened before the host sent it */
  private arrived(id: string): Promise<void> {
    const item = this.project.item(id);
    if (!this.opens(id) || !item || isLevel(item.kind) || this.here.has(id)) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const done = (): void => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, ARRIVES_MS);
      this.waiting.set(id, [...(this.waiting.get(id) ?? []), done]);
    });
  }

  /* the host gave this guest another access: every document is read again, written or looked at */
  access(access: 'edit' | 'look' | 'host'): void {
    const looking = access === 'look';
    if (looking === this.looking) {
      return;
    }
    this.looking = looking;
    void this.ready.then(() => {
      this.stale('all');
    });
  }

  /* a document as the host has it now, with what this guest changed and the host did not carry out yet */
  shown(drawing: Shared, identity: DocumentIdentity, form: SharedForm): void {
    const id = identity.id;
    if (!this.project.item(id) || !this.opens(id)) {
      return;
    }
    this.forms.set(id, form);
    const arrived = (): void => {
      this.here.add(id);
      const waiting = this.waiting.get(id) ?? [];
      this.waiting.delete(id);
      for (const done of waiting) {
        done();
      }
    };
    if (form.canvas) {
      return void this.project
        .canvas(id, form.docOf(drawing) as CanvasDocument)
        .catch(ignored('backends/guest/scope'))
        .finally(arrived);
    }
    /* the name the item has now: the identity is the one the document was first sent with, and the item may have been
       renamed since */
    const text = form.pageText({ ...identity, name: this.sharedItems.get(id)?.name ?? identity.name }, drawing);
    if (this.project.text(id) === text) {
      arrived();
      return;
    }
    this.project.write(id, text).catch(ignored('backends/guest/scope')).finally(arrived);
  }

  /* The items as the host has them now: the ones that are new show, the ones that changed show as they are, and the
     ones that are gone are taken away, with their documents. */
  items(items: readonly SharedItem[]): void {
    const now = new Set(items.map(one => one.id));
    for (const id of this.sharedItems.keys()) {
      if (!now.has(id)) {
        this.forms.delete(id);
        this.here.delete(id);
        this.said.delete(id);
      }
    }
    this.sharedItems = new Map(items.map(one => [one.id, one]));
    this.project.set(items).catch(ignored('backends/guest/scope'));
  }

  /* the labels of this guest's own Undo and Redo of a document, as the host says them */
  told(doc: string, labels: { undo: string; redo: string }): void {
    this.said.set(doc, labels);
    void this.ready.then(() => {
      this.tellHistory();
    });
  }

  private listOf(of: Map<string, string[]>): string[] {
    let list = of.get(this.current);
    if (!list) {
      of.set(this.current, (list = []));
    }
    return list;
  }
  /* this guest changed a document while the one that shows showed */
  private made(doc: string): void {
    const changed = this.listOf(this.changedWhile);
    changed.push(doc);
    if (changed.length > 200) {
      changed.shift();
    }
    this.undoneWhile.set(this.current, []);
  }
  /* the document whose change Undo (or Redo) takes back: the last one this guest changed while this one showed that
     the host still has a step of, or the one that shows */
  private target(redo: boolean): string {
    const list = this.listOf(redo ? this.undoneWhile : this.changedWhile);
    for (let at = list.length - 1; at >= 0; at--) {
      const labels = this.said.get(nth(list, at));
      if (redo ? labels?.redo : labels?.undo) {
        return nth(list, at);
      }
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
}
