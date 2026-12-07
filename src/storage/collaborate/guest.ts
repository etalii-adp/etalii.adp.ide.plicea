/* A collaboration at a guest (spec 102, contracts/protocol.md): it takes messages from the host's peer alone, whose key
   is in the link, and answers no other (research R3). It holds the drawing as the host last sent it, with what this
   page drew and the host has not answered yet laid over it, and tells the page what changed. Nothing here draws or
   knows a network: it speaks through a Wire. */
import type { DocumentIdentity } from '../../backend/disk/identity';
import type { From, Wire } from './channel';
import { sharedFormOf, type SharedForm } from './forms';
import { applied, changeFrom, changeOf, isEmpty, patchOf, type Change, type Shared } from './patch';
import {
  hostMessage,
  otherVersion,
  type Access,
  type Crumb,
  type Doing,
  type EndedWhy,
  type HostMessage,
  type Participant,
  type RefusedCode,
} from './protocol';

/* how often this page's presence is sent, at most (research R6) */
const PRESENCE_MS = 1000 / 30;

/* what the guest's page is told */
export interface GuestEvents {
  /* the document as it is to be shown now, as its objects, what identifies it, and how it is shared */
  drawing?(drawing: Shared, identity: DocumentIdentity, form: SharedForm): void;
  roster?(participants: readonly Participant[]): void;
  presence?(by: string, doing: Doing): void;
  access?(access: Access): void;
  trail?(trail: readonly Crumb[]): void;
  labels?(labels: { undo: string; redo: string }): void;
  refused?(code: RefusedCode, message: string): void;
  ended?(why: EndedWhy): void;
}

export const ENDED_WORDS: Record<EndedWhy, string> = {
  stopped: 'The host ended the collaboration.',
  disconnected: 'The host ended your part in the collaboration.',
  deleted: 'The document was deleted by the host.',
  unreadable: 'The document can no longer be read at the host.',
  away: 'The host has been away too long; the collaboration ended.',
};

export class GuestCollaboration {
  private host?: From;
  private seq = 0;
  private sentId = 0;
  private confirmed?: Shared;
  private identity?: DocumentIdentity;
  /* how the document is shared, as the kind of the last item of its breadcrumb says; none before the welcome */
  private form?: SharedForm;
  /* what this page changed that the host has not answered yet, by the id it was sent with */
  private pending = new Map<number, Change>();
  private presenceAt = 0;
  private presenceWaiting?: Doing;
  you = '';
  access: Access = 'look';
  labels = { undo: '', redo: '' };
  over = false;

  constructor(
    private readonly wire: Wire,
    private readonly hostKey: string,
    private readonly events: GuestEvents,
  ) {
    wire.onMessage((message, from) => this.heard(message, from));
    wire.onLeave(from => {
      if (from.peer === this.host?.peer) this.events.roster?.([]);
    });
  }

  /* joins by a link's code, once the host's peer is there; answers when the host was asked */
  join(link: string, name: string): void {
    const ask = (peer: string): void => this.wire.send({ v: 1, t: 'join', link, name }, peer);
    this.wire.onJoin(from => {
      if (from.user !== this.hostKey || this.over) return;
      this.host = from;
      ask(from.peer);
    });
  }

  /* the document as this page shows it: the host's, with what was sent and not answered laid over it */
  shown(): Shared | undefined {
    if (!this.confirmed || !this.form) return undefined;
    let drawing = this.confirmed;
    for (const change of this.pending.values()) drawing = applied(drawing, change, this.form.lines);
    return drawing;
  }

  /* this page changed the document to after, as the page holds it: the change goes to the host, and shows at once */
  changed(after: unknown, label: string): void {
    const before = this.shown();
    const form = this.form;
    if (!before || !form || !this.host || this.over) return;
    const change = changeOf(before, form.sharedOf(after, before), form.lines);
    if (isEmpty(change)) return;
    const id = ++this.sentId;
    this.pending.set(id, change);
    this.wire.send({ v: 1, t: 'patch', id, patch: patchOf(change, label, form.lines) }, this.host.peer);
    this.tell();
  }
  undo(redo = false): void {
    if (this.host && !this.over) this.wire.send({ v: 1, t: redo ? 'redo' : 'undo' }, this.host.peer);
  }
  /* what this page does now; sent at most thirty times a second, the last of a burst always */
  doing(doing: Doing): void {
    if (!this.host || this.over) return;
    this.presenceWaiting = { ...this.presenceWaiting, ...doing };
    const wait = this.presenceAt + PRESENCE_MS - Date.now();
    if (wait > 0) {
      setTimeout(() => this.flushPresence(), wait);
      return;
    }
    this.flushPresence();
  }
  private flushPresence(): void {
    if (!this.presenceWaiting || !this.host) return;
    this.presenceAt = Date.now();
    this.wire.send({ v: 1, t: 'presence', ...this.presenceWaiting }, this.host.peer);
    this.presenceWaiting = undefined;
  }
  async leave(): Promise<void> {
    if (this.host && !this.over) this.wire.send({ v: 1, t: 'leave' }, this.host.peer);
    this.forget();
    await this.wire.close();
  }

  private tell(): void {
    const drawing = this.shown();
    if (drawing && this.identity && this.form) this.events.drawing?.(drawing, this.identity, this.form);
  }
  /* forgets the drawing, as when the collaboration ended (FR-013) */
  private forget(): void {
    this.over = true;
    this.confirmed = undefined;
    this.pending.clear();
  }

  private heard(raw: unknown, from: From): void {
    if (from.user !== this.hostKey || this.over) return;
    if (otherVersion(raw)) {
      this.forget();
      this.events.refused?.('version', 'This link was made by another version of Plicea.');
      return;
    }
    const message = hostMessage(raw);
    if (message) this.take(message);
  }

  private take(message: HostMessage): void {
    switch (message.t) {
      case 'welcome': {
        const form = sharedFormOf(message.trail.at(-1)?.kind ?? '');
        if (!form) {
          /* a kind no tool of this version shares: nothing of it can be shown */
          this.forget();
          this.events.refused?.('version', 'This link shares a kind of document this version of Plicea cannot show.');
          return;
        }
        const read = form.welcomed(message.document);
        if ('error' in read) return;
        this.form = form;
        this.you = message.you;
        this.seq = message.seq;
        this.confirmed = read.shared;
        this.identity = read.identity;
        this.pending.clear();
        this.access = message.participants.find(one => one.id === message.you)?.access ?? 'look';
        this.labels = { undo: message.undo, redo: message.redo };
        this.events.roster?.(message.participants);
        this.events.trail?.(message.trail);
        this.events.access?.(this.access);
        this.events.labels?.(this.labels);
        this.tell();
        return;
      }
      case 'patched': {
        if (!this.confirmed || !this.form) return;
        if (message.seq !== this.seq + 1) {
          this.wire.send({ v: 1, t: 'again' }, this.host!.peer);
          return;
        }
        const change = changeFrom(message.patch, this.form.lines);
        if ('wrong' in change) {
          this.wire.send({ v: 1, t: 'again' }, this.host!.peer);
          return;
        }
        this.seq = message.seq;
        this.confirmed = applied(this.confirmed, change, this.form.lines);
        if (message.of !== undefined) this.pending.delete(message.of);
        this.labels = { undo: message.undo, redo: message.redo };
        this.events.labels?.(this.labels);
        this.tell();
        return;
      }
      case 'presence': {
        const { v: _v, t: _t, by, ...doing } = message;
        this.events.presence?.(by, doing);
        return;
      }
      case 'roster':
        this.events.roster?.(message.participants);
        return;
      case 'access':
        this.access = message.access;
        this.events.access?.(message.access);
        return;
      case 'trail':
        this.events.trail?.(message.trail);
        return;
      case 'refused':
        if (message.code === 'link' || message.code === 'version' || message.code === 'full') this.forget();
        this.events.refused?.(message.code, message.message);
        return;
      case 'ended':
        this.forget();
        this.events.ended?.(message.why);
        return;
    }
  }
}
