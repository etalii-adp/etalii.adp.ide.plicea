/* A collaboration at a guest (spec 102, contracts/protocol.md): it takes messages from the host's peer alone, whose key
   is in the link, and answers no other (research R3). It holds the drawing as the host last sent it, with what this
   page drew and the host has not answered yet laid over it, and tells the page what changed. Nothing here draws or
   knows a network: it speaks through a Wire. */
import type { DocumentIdentity } from '../../platform/adp-file';
import type { From, Wire } from './wire';
import type { FormOf, SharedForm } from '../../platform/service/sharing';
import type { SharedFindings } from './findings';
import { applied, changeFrom, changeOf, isEmpty, mergedChange, patchOf, sentChange, type Change } from './patch';
import type { Shared } from '../../platform/service/sharing';
import {
  hostMessage,
  MOST_PARTS,
  otherVersion,
  type Access,
  type Crumb,
  type Doing,
  type EndedWhy,
  type HostMessage,
  type Participant,
  type RefusedCode,
  type SharedItem,
} from './protocol';
import { present } from '../../platform/present';

/* how often this page's presence is sent, at most (research R6) */
const PRESENCE_MS = 1000 / 30;

/* what the guest's page is told */
export interface GuestEvents {
  /* a document as it is to be shown now, as its objects, what identifies it (its id is its item's), and how it is
     shared */
  drawing?: (drawing: Shared, identity: DocumentIdentity, form: SharedForm) => void;
  /* the items of a shared hierarchy, as the host has them now: first with the welcome, then whenever they change */
  items?: (items: readonly SharedItem[]) => void;
  /* the labels of this page's own Undo and Redo of one document of a shared hierarchy */
  docLabels?: (doc: string, labels: { undo: string; redo: string }) => void;
  roster?: (participants: readonly Participant[]) => void;
  presence?: (by: string, doing: Doing) => void;
  access?: (access: Access) => void;
  trail?: (trail: readonly Crumb[]) => void;
  labels?: (labels: { undo: string; redo: string }) => void;
  /* what the checks of the host's project found in what is shared, all of it each time */
  findings?: (found: SharedFindings) => void;
  refused?: (code: RefusedCode, message: string) => void;
  ended?: (why: EndedWhy) => void;
  /* the version of the tool this page makes the documents of a kind with, where it has one: the host says its own
     before it welcomes, and a page that has another takes no part (refused, 'version') */
  runs?: (kind: string) => string | undefined;
}

export const ENDED_WORDS: Record<EndedWhy, string> = {
  stopped: 'The host ended the collaboration.',
  disconnected: 'The host ended your part in the collaboration.',
  deleted: 'The document was deleted by the host.',
  unreadable: 'The document can no longer be read at the host.',
  away: 'The host has been away too long; the collaboration ended.',
};

/* a document this page holds: as the host last sent it, what identifies it, how it is shared, and what this page
   changed that the host has not answered yet, by the id it was sent with */
interface Held {
  confirmed: Shared;
  identity: DocumentIdentity;
  form: SharedForm;
  pending: Map<number, Change>;
}

/* A guest's side of a collaboration: what the host shared, and the changes sent to it and taken from it. */
export class GuestCollaboration {
  private host?: From;
  private seq = 0;
  private sentId = 0;
  /* the documents this page holds, by the id of their item; '' where one document is shared */
  private readonly held = new Map<string, Held>();
  /* the items of a shared hierarchy, where one is shared */
  items: readonly SharedItem[] | undefined;
  private presenceAt = 0;
  private presenceWaiting?: Doing;
  you = '';
  access: Access = 'look';
  labels = { undo: '', redo: '' };
  over = false;

  constructor(
    private readonly wire: Wire,
    private readonly hostKey: string,
    /* how each kind of item is shared: what collaborate hands the page (src/tools/base/collaborate/0.0.1/forms.ts) */
    private readonly formOf: FormOf,
    private readonly events: GuestEvents,
  ) {
    wire.onMessage((message, from) => {
      this.heard(message, from);
    });
    wire.onLeave(from => {
      if (from.peer === this.host?.peer) {
        this.unanswered();
        this.events.roster?.([]);
      }
    });
  }

  /* joins by a link's code, once the host's peer is there; answers when the host was asked */
  join(link: string, name: string): void {
    const ask = (peer: string): void => {
      this.wire.send({ v: 1, t: 'join', link, name }, peer);
    };
    this.wire.onJoin(from => {
      if (from.user !== this.hostKey || this.over) {
        return;
      }
      this.host = from;
      ask(from.peer);
    });
  }

  /* whether a hierarchy is shared, and not one document */
  get scoped(): boolean {
    return this.items !== undefined;
  }
  /* the key a document is held by: its id in a shared hierarchy, '' where one document is shared */
  private readonly keyOf = (doc?: string): string => (this.scoped ? (doc ?? '') : '');
  private readonly ofDoc = (key: string): { doc?: string } => (key ? { doc: key } : {});

  /* a document as this page shows it: the host's, with what was sent and not answered laid over it */
  shown(doc?: string): Shared | undefined {
    const held = this.held.get(this.keyOf(doc));
    if (!held) {
      return undefined;
    }
    let drawing = held.confirmed;
    /* where the kind merges, a change made from an earlier text keeps what the host changed since, as at the host */
    for (const change of held.pending.values()) {
      drawing = applied(drawing, mergedChange(drawing, change, held.form.lines), held.form.lines);
    }
    return drawing;
  }
  /* whether this page holds a document of a shared hierarchy */
  holds(doc: string): boolean {
    return this.held.has(doc);
  }

  /* This page changed a document to after, as the page holds it: the change goes to the host, and shows at once.
     from is the document the page changed, where the host's changes reached this page after the page last showed it:
     where the kind merges, the change is made from it, so that the host keeps what it changed since rather than
     having it taken away (the host's own changes are made so too, HostCollaboration.hostChanged). */
  changed(after: unknown, label: string, doc?: string, from?: unknown): void {
    const key = this.keyOf(doc);
    const held = this.held.get(key);
    const shown = this.shown(doc);
    if (!held || !shown || !this.host || this.over) {
      return;
    }
    const { form } = held;
    const before = from === undefined || !form.lines.merged ? shown : form.sharedOf(from, shown);
    const change = sentChange(changeOf(before, form.sharedOf(after, before), form.lines), before, form.lines);
    if (isEmpty(change)) {
      return;
    }
    const id = ++this.sentId;
    held.pending.set(id, change);
    this.wire.send(
      { v: 1, t: 'patch', id, patch: patchOf(change, label, form.lines), ...this.ofDoc(key) },
      this.host.peer,
    );
    this.tell(key);
  }
  undo(redo = false, doc?: string): void {
    if (this.host && !this.over) {
      this.wire.send({ v: 1, t: redo ? 'redo' : 'undo', ...this.ofDoc(this.keyOf(doc)) }, this.host.peer);
    }
  }
  /* what was asked of the host and not answered whole yet, by the id it was asked with */
  private readonly asked = new Map<
    number,
    { parts: string[]; done: (text: string) => void; fail: (why: Error) => void }
  >();
  /* Asks the host for what a document shows and does not hold (HostSide.asked): the text of the answer, or an Error with
     the sentence the host refused it with. */
  ask(name: string, args: string, doc?: string): Promise<string> {
    const { host } = this;
    if (!host || this.over) {
      return Promise.reject(new Error('The host is not here.'));
    }
    const id = ++this.sentId;
    return new Promise((done, fail) => {
      this.asked.set(id, { parts: [], done, fail });
      this.wire.send({ v: 1, t: 'ask', id, name, args, ...this.ofDoc(this.keyOf(doc)) }, host.peer);
    });
  }
  /* a part of an answer; the parts come in their order, and one that does not is no answer */
  private answered({ id, part, parts, text, wrong }: Extract<HostMessage, { t: 'answer' }>): void {
    const one = this.asked.get(id);
    if (!one) {
      return;
    }
    if (wrong !== undefined || part !== one.parts.length || part >= parts || parts > MOST_PARTS) {
      this.asked.delete(id);
      one.fail(new Error(wrong ?? 'The answer of the host did not arrive whole.'));
      return;
    }
    one.parts.push(text);
    if (one.parts.length === parts) {
      this.asked.delete(id);
      one.done(one.parts.join(''));
    }
  }
  /* what was asked is answered no more, as once the host is away */
  private unanswered(): void {
    const asked = [...this.asked.values()];
    this.asked.clear();
    for (const one of asked) {
      one.fail(new Error('The host did not answer.'));
    }
  }
  /* what this page does now; sent at most thirty times a second, the last of a burst always */
  doing(doing: Doing): void {
    if (!this.host || this.over) {
      return;
    }
    this.presenceWaiting = { ...this.presenceWaiting, ...doing };
    const wait = this.presenceAt + PRESENCE_MS - Date.now();
    if (wait > 0) {
      setTimeout(() => {
        this.flushPresence();
      }, wait);
      return;
    }
    this.flushPresence();
  }
  private flushPresence(): void {
    if (!this.presenceWaiting || !this.host) {
      return;
    }
    this.presenceAt = Date.now();
    this.wire.send({ v: 1, t: 'presence', ...this.presenceWaiting }, this.host.peer);
    this.presenceWaiting = undefined;
  }
  async leave(): Promise<void> {
    if (this.host && !this.over) {
      this.wire.send({ v: 1, t: 'leave' }, this.host.peer);
    }
    this.forget();
    await this.wire.close();
  }

  private tell(key: string): void {
    const held = this.held.get(key);
    const drawing = this.shown(key || undefined);
    if (held && drawing) {
      this.events.drawing?.(drawing, held.identity, held.form);
    }
  }
  /* forgets the drawing, as when the collaboration ended (FR-013) */
  private forget(): void {
    this.over = true;
    this.unanswered();
    this.held.clear();
    this.items = undefined;
  }
  /* holds a document as the host sent it */
  private hold(key: string, form: SharedForm, text: string): boolean {
    const read = form.welcomed(text);
    if ('error' in read) {
      return false;
    }
    this.held.set(key, { confirmed: read.shared, identity: read.identity, form, pending: new Map() });
    return true;
  }

  private heard(raw: unknown, from: From): void {
    if (from.user !== this.hostKey || this.over) {
      return;
    }
    if (otherVersion(raw)) {
      this.forget();
      this.events.refused?.('version', 'This link was made by another version of Plicea.');
      return;
    }
    const message = hostMessage(raw);
    if (message) {
      this.take(message);
    }
  }

  private take(message: HostMessage): void {
    switch (message.t) {
      case 'welcome': {
        if (message.items) {
          /* a hierarchy: its items now, its documents each in a message of its own after it */
          this.held.clear();
          this.items = message.items;
          this.you = message.you;
          this.seq = message.seq;
          this.access = message.participants.find(one => one.id === message.you)?.access ?? 'look';
          this.events.roster?.(message.participants);
          this.events.trail?.(message.trail);
          this.events.access?.(this.access);
          this.events.items?.(message.items);
          return;
        }
        const form = this.formOf(message.trail.at(-1)?.kind ?? '');
        if (!form) {
          /* a kind no tool of this version shares: nothing of it can be shown */
          this.forget();
          this.events.refused?.('version', 'This link shares a kind of document this version of Plicea cannot show.');
          return;
        }
        if (!this.hold('', form, message.document)) {
          return;
        }
        this.you = message.you;
        this.seq = message.seq;
        this.access = message.participants.find(one => one.id === message.you)?.access ?? 'look';
        this.labels = { undo: message.undo, redo: message.redo };
        this.events.roster?.(message.participants);
        this.events.trail?.(message.trail);
        this.events.access?.(this.access);
        this.events.labels?.(this.labels);
        this.tell('');
        return;
      }
      case 'items': {
        if (!this.items) {
          return;
        }
        this.items = message.items;
        const open = new Set(message.items.filter(item => item.open).map(item => item.id));
        for (const key of this.held.keys()) {
          if (!open.has(key)) {
            this.held.delete(key);
          }
        }
        this.events.items?.(message.items);
        return;
      }
      case 'document': {
        const item = this.items?.find(one => one.id === message.doc && one.open);
        const form = item && this.formOf(item.kind);
        if (!form || !this.hold(message.doc, form, message.document)) {
          return;
        }
        this.events.docLabels?.(message.doc, { undo: message.undo, redo: message.redo });
        this.tell(message.doc);
        return;
      }
      case 'patched': {
        if (message.seq !== this.seq + 1) {
          if (this.host) {
            this.wire.send({ v: 1, t: 'again' }, this.host.peer);
          }
          return;
        }
        const key = this.keyOf(message.doc);
        const held = this.held.get(key);
        /* a change of a document this page does not hold yet: it comes whole, with the changes up to now */
        if (!held) {
          this.seq = message.seq;
          return;
        }
        const change = changeFrom(message.patch, held.form.lines);
        if ('wrong' in change) {
          if (this.host) {
            this.wire.send({ v: 1, t: 'again' }, this.host.peer);
          }
          return;
        }
        this.seq = message.seq;
        held.confirmed = applied(held.confirmed, change, held.form.lines);
        if (message.of !== undefined) {
          held.pending.delete(message.of);
        }
        const labels = { undo: message.undo, redo: message.redo };
        if (key) {
          this.events.docLabels?.(key, labels);
        } else {
          this.labels = labels;
          this.events.labels?.(labels);
        }
        this.tell(key);
        return;
      }
      case 'presence': {
        const { v: _v, t: _t, by, ...doing } = message;
        this.events.presence?.(by, doing);
        return;
      }
      case 'answer':
        this.answered(message);
        return;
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
      case 'tools': {
        /* The host's project makes the documents of a kind with another version of its tool than this page has: what
           one writes the other may not read, so this page leaves and says which. */
        const other = message.tools.find(one => {
          const own = this.events.runs?.(one.kind);
          return own !== undefined && own !== one.version;
        });
        if (!other) {
          return;
        }
        const called = this.formOf(other.kind)?.called ?? other.kind;
        if (this.host) {
          this.wire.send({ v: 1, t: 'leave' }, this.host.peer);
        }
        this.forget();
        this.events.refused?.(
          'version',
          `The host runs version ${other.version} of the ${called} tool, and this page has version ${present(this.events.runs, 'this.events.runs')(other.kind)}. Open the link again once both have the same version.`,
        );
        return;
      }
      case 'findings':
        this.events.findings?.({ findings: message.findings, checks: message.checks });
        return;
      case 'refused':
        if (message.code === 'link' || message.code === 'version' || message.code === 'full') {
          this.forget();
        }
        this.events.refused?.(message.code, message.message);
        return;
      case 'ended':
        this.forget();
        this.events.ended?.(message.why);
        return;
    }
  }
}
