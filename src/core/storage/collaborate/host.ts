/* A collaboration at the host (spec 102, data-model.md, contracts/protocol.md): its links, its participants, the steps
   of each, and the drawing, which is changed here alone (FR-011). A guest's message is checked before anything is
   done with it (FR-047); a guest that may only look has every change refused here, whatever its page shows (FR-031).
   The page hands it the drawing as it is, a way to write it for the collaboration, and the breadcrumb; it hands the
   page what the others are doing. Nothing here draws or knows a network: it speaks through a Wire. */
import { perhaps } from '../../platform/present';
import type { DocumentIdentity } from '../../platform/adp-file';
import { Avatars } from './avatars';
import type { From, Wire } from './wire';
import { randomCode } from './link';
import type { SharedForm } from '../../platform/service/sharing';
import type { SharedFindings } from './findings';
import { applied, changeFrom, changeOf, isEmpty, mergedChange, patchOf, sentChange, Steps, type Change } from './patch';
import type { Shared } from '../../platform/service/sharing';
import {
  guestMessage,
  otherVersion,
  PROTOCOL_VERSION,
  type Crumb,
  type Doing,
  type EndedWhy,
  type GuestMessage,
  type HostMessage,
  type Participant,
  type RefusedCode,
  type SharedItem,
  type SharedTool,
  ANSWER_PART,
  MOST_PARTS,
} from './protocol';

/* how long a link can be used to join, in minutes (FR-022) */
export const LINK_TIMES = [15, 60, 8 * 60, 24 * 60] as const;
export const DEFAULT_LINK_MINUTES = 60;
/* the most guests besides the host (FR-035) */
export const MOST_GUESTS = 10;
/* how long a participant that is away stays before it is gone (spec, edge cases) */
export const AWAY_MS = 60_000;
/* how often a guest's presence is taken, at most (research R6) */
const PRESENCE_PER_SECOND = 30;
/* how many questions of one guest are answered at once */
const MOST_ASKING = 16;
/* the wait before a wrong code is answered: doubling from this, to the most (FR-025) */
const FIRST_WAIT_MS = 500;
const MOST_WAIT_MS = 60_000;

export interface Link {
  code: string;
  access: 'edit' | 'look';
  until: number;
  ended: boolean;
}

/* a participant as the host keeps it: what the others know, and what only the host does */
interface Kept extends Participant {
  peer: string;
  user: string;
  link: string;
  doing: Doing;
  heardAt: number;
  awaySince?: number;
  /* the documents of a shared hierarchy this one was sent */
  sent: Set<string>;
}

/* what the host's page hands a collaboration of one document */
export interface DocSide {
  /* how the document is shared: a drawing, a mind map (forms.ts) */
  form: SharedForm;
  /* the document as it is now, as its objects, with what identifies it; undefined where it cannot be read */
  drawing: () => { identity: DocumentIdentity; drawing: Shared } | undefined;
  /* writes the document for the collaboration: as no command of the history (research R8) */
  write: (drawing: Shared) => Promise<void>;
}
/* What the host's page hands a collaboration of a hierarchy (an area or a group and what is under it): the items a
   guest sees, and each document of them, by the id of its item; undefined where it is not shared, or is on its way. */
export interface ScopeSide {
  items: () => SharedItem[];
  doc: (id: string) => DocSide | undefined;
}
/* what the host's page hands a collaboration: one document, or a hierarchy (scope) */
export type HostSide = (DocSide | { scope: ScopeSide }) & {
  /* the names and kinds of the path to the document, or to the item whose hierarchy is shared, from the root
     (FR-007) */
  trail: () => Crumb[];
  /* The version of the tool the host's project makes the documents of each kind that is shared with, where the page
     knows it: a guest is told before it is welcomed and whenever one is another, and takes no part with a page that
     has another version of one of them (toolsNow). */
  tools?: () => readonly SharedTool[];
  /* What a guest asks of a document that is shared, which it looks at and which is no part of the document: the answer of
     a call of a tool that is only looked at, or the bytes of a file the document shows (asks.ts of collaborate). A
     guest that may only look asks as well, since nothing changes. The text of the answer, or an Error with the sentence
     the guest is told. */
  asked?: (name: string, args: string, doc?: string) => Promise<string>;
  /* what the checks of the host's project found in what is shared, where the page knows it: a guest is told once it is
     welcomed, and whenever it is another (findingsNow) */
  findings?: () => SharedFindings | undefined;
  /* the time now, in milliseconds; a test moves it on */
  now?: () => number;
  /* waits a while; a test does not wait */
  wait?: (ms: number) => Promise<void>;
};

const MESSAGES = {
  link: 'This link is not valid. Ask for a new one.',
  version: 'This link was made by another version of Plicea. Open it again once both are the same version.',
  full: 'The collaboration is full.',
  look: 'You can only look at this document.',
};

/* A host's side of a collaboration: the links to the guests, who takes part, and the steps of each shared document. */
export class HostCollaboration {
  readonly links: Link[] = [];
  private readonly participants = new Map<string, Kept>();
  private readonly avatars = new Avatars();
  /* the steps of each document, by its id ('' where one document is shared) */
  private readonly stepsOf = new Map<string, Steps>();
  private readonly banned = new Set<string>();
  private readonly wrong = new Map<string, { count: number }>();
  private readonly listeners = new Set<() => void>();
  private seq = 0;
  private me!: Kept;
  private ended = false;
  /* the changes are carried out one after the other, each on what the one before left */
  private turn: Promise<unknown> = Promise.resolve();
  private joined: Promise<void> = Promise.resolve();

  private constructor(
    private readonly wire: Wire,
    private readonly side: HostSide,
    private readonly name: string,
    /* the room the pages meet in, which the wire was made for */
    readonly room: string,
  ) {
    wire.onMessage((message, from) => {
      this.heard(message, from);
    });
    wire.onLeave(from => {
      this.left(from);
    });
  }
  /** Starts a collaboration on a wire: `ready` settles once the host is a participant of it. */
  static open(wire: Wire, side: HostSide, name: string, room: string = randomCode()): HostCollaboration {
    const host = new HostCollaboration(wire, side, name, room);
    host.joined = host.join();
    return host;
  }
  /** settles once the host is the first participant */
  get ready(): Promise<void> {
    return this.joined;
  }
  private async join(): Promise<void> {
    const self = await this.wire.self();
    this.me = {
      id: self.peer,
      peer: self.peer,
      user: self.user,
      name: this.name,
      avatar: this.avatars.next([]),
      access: 'host',
      state: 'here',
      link: '',
      doing: {},
      heardAt: this.now(),
      sent: new Set(),
    };
    this.participants.set(self.peer, this.me);
  }

  private readonly now = (): number => this.side.now?.() ?? Date.now();
  private readonly wait = (ms: number): Promise<void> =>
    this.side.wait ? this.side.wait(ms) : new Promise(done => setTimeout(done, ms));

  /* whether a hierarchy is shared, and not one document */
  get scoped(): boolean {
    return 'scope' in this.side;
  }
  /* The side of a document, by the id of its item: the one document where one is shared, whatever is named; in a
     shared hierarchy the one named, where it is an item a guest opens. */
  private docSide(doc?: string): { key: string; side: DocSide } | undefined {
    const side = this.side;
    if (!('scope' in side)) {
      return { key: '', side };
    }
    if (!doc || !side.scope.items().some(item => item.id === doc && item.open)) {
      return undefined;
    }
    const found = side.scope.doc(doc);
    return found && { key: doc, side: found };
  }
  private steps(key: string, form: SharedForm): Steps {
    let steps = this.stepsOf.get(key);
    if (!steps) {
      steps = new Steps(id => this.participants.get(id)?.name ?? 'someone', form.lines);
      this.stepsOf.set(key, steps);
    }
    return steps;
  }
  private labelsOf(id: string, key: string): { undo: string; redo: string } {
    return this.stepsOf.get(key)?.labels(id) ?? { undo: '', redo: '' };
  }
  /* the doc a message is of, where a hierarchy is shared */
  private readonly ofDoc = (key: string): { doc?: string } => (key ? { doc: key } : {});

  /* the host's key, which a link carries so that a guest takes the host's peer alone */
  get hostKey(): string {
    return this.me.user;
  }
  get id(): string {
    return this.me.id;
  }

  /* ---- what the page asks --------------------------------------------------------------------------------- */

  /* tells the page whenever the participants or what they do changed */
  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /* every participant as the others know it, the host first */
  roster(): Participant[] {
    return [...this.participants.values()]
      .filter(one => one.state !== 'gone')
      .map(({ id, name, avatar, access, state }) => ({ id, name, avatar, access, state }));
  }
  /* what each participant does now, by id */
  doings(): Map<string, Doing> {
    return new Map([...this.participants.values()].map(one => [one.id, one.doing]));
  }
  /* the link of each guest, for the host's panel */
  linkOf(id: string): Link | undefined {
    return this.links.find(link => link.code === this.participants.get(id)?.link);
  }

  /* a new link, with its access and how long it can be used to join (FR-030, FR-033) */
  addLink(access: 'edit' | 'look' = 'edit', minutes: number = DEFAULT_LINK_MINUTES): Link {
    const link: Link = { code: randomCode(), access, until: this.now() + minutes * 60_000, ended: false };
    this.links.push(link);
    this.changed();
    return link;
  }
  /* ends a link before its time; the guests that came by it stay (FR-023) */
  endLink(code: string): void {
    const link = this.links.find(one => one.code === code);
    if (link) {
      link.ended = true;
    }
    this.changed();
  }

  /* changes the access of a guest (FR-031) */
  setAccess(id: string, access: 'edit' | 'look'): void {
    const one = this.participants.get(id);
    if (!one || one === this.me) {
      return;
    }
    one.access = access;
    this.send({ v: 1, t: 'access', access }, one.peer);
    this.broadcastRoster();
  }
  /* disconnects a guest, which cannot come back by any link of this collaboration under its key (FR-032) */
  disconnect(id: string): void {
    const one = this.participants.get(id);
    if (!one || one === this.me) {
      return;
    }
    this.banned.add(one.user);
    this.send({ v: 1, t: 'ended', why: 'disconnected' }, one.peer);
    this.remove(one);
  }
  /* ends the collaboration for everyone, with why (FR-034) */
  async stop(why: EndedWhy = 'stopped'): Promise<void> {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.send({ v: 1, t: 'ended', why });
    for (const link of this.links) {
      link.ended = true;
    }
    this.changed();
    await this.wire.close();
  }
  get running(): boolean {
    return !this.ended;
  }

  /* The host changed the document, from what it was to what it is to be, as the page holds it: one step of the
     host's, written and sent. */
  hostChanged(after: unknown, label: string, doc?: string, from?: unknown): Promise<void> {
    return this.inTurn(async () => {
      const found = this.docSide(doc);
      const now = found?.side.drawing();
      if (!found || !now) {
        return;
      }
      const { form } = found.side;
      /* the change the host's page made from the document it showed, which a guest's change may have reached since:
         where the kind merges, both are kept */
      const base = from === undefined || !form.lines.merged ? now.drawing : form.sharedOf(from, now.drawing);
      const change = sentChange(changeOf(base, form.sharedOf(after, base), form.lines), base, form.lines);
      await this.carryOut(this.me, label, found, now.drawing, change, true);
    });
  }
  /* the host's own Undo and Redo of a document; says why where nothing is done */
  hostUndo(redo = false, doc?: string): Promise<string | undefined> {
    return this.inTurn(() => this.undoOf(this.me, redo, doc));
  }
  /* the labels of the host's own Undo and Redo of a document */
  hostLabels(doc?: string): { undo: string; redo: string } {
    return this.labelsOf(this.me.id, this.docSide(doc)?.key ?? '');
  }
  /* The drawing changed otherwise, as outside the IDE: what changed is sent, and is no step of anyone. */
  outside(before: Shared, after: Shared, doc?: string): void {
    const found = this.docSide(doc);
    if (!found) {
      return;
    }
    const { form } = found.side;
    const change = changeOf(before, after, form.lines);
    if (isEmpty(change)) {
      return;
    }
    this.stepsOf.get(found.key)?.removedOutside(change.remove);
    this.seq++;
    /* every guest is sent every change, so that its seq holds; one that does not hold the document yet leaves it */
    for (const one of this.guests()) {
      this.send(
        {
          v: 1,
          t: 'patched',
          seq: this.seq,
          by: '',
          patch: patchOf(change, 'Change', form.lines),
          ...this.labelsOf(one.id, found.key),
          ...this.ofDoc(found.key),
        },
        one.peer,
      );
    }
  }
  /* The items of a shared hierarchy changed, or a document of it arrived: the guests get the items as they are now
     and every document they do not hold yet. */
  itemsChanged(): void {
    if (!('scope' in this.side)) {
      return;
    }
    const items = this.side.scope.items();
    const open = new Set(items.filter(item => item.open).map(item => item.id));
    for (const one of this.guests()) {
      for (const id of one.sent) {
        if (!open.has(id)) {
          one.sent.delete(id);
        }
      }
      this.send({ v: 1, t: 'items', items }, one.peer);
      this.documentsTo(one, items);
    }
    for (const [key] of this.stepsOf) {
      if (key && !open.has(key)) {
        this.stepsOf.delete(key);
      }
    }
    this.changed();
  }
  /* the documents of the shared hierarchy a guest does not hold yet, where they are there */
  private documentsTo(one: Kept, items: readonly SharedItem[]): void {
    if (!('scope' in this.side)) {
      return;
    }
    for (const item of items) {
      if (!item.open || one.sent.has(item.id)) {
        continue;
      }
      const side = this.side.scope.doc(item.id);
      const now = side?.drawing();
      if (!side || !now) {
        continue;
      }
      one.sent.add(item.id);
      this.send(
        {
          v: 1,
          t: 'document',
          doc: item.id,
          document: side.form.welcomeText(now.identity, now.drawing),
          ...this.labelsOf(one.id, item.id),
        },
        one.peer,
      );
    }
  }
  /* the document was renamed or moved: the guests get the new breadcrumb */
  trailChanged(): void {
    this.send({ v: 1, t: 'trail', trail: this.side.trail() });
  }
  /* what the host does now, sent to the guests */
  hostDoing(doing: Doing): void {
    Object.assign(this.me.doing, doing);
    this.send({ v: 1, t: 'presence', by: this.me.id, ...doing });
    this.changed();
  }

  /* ---- what the guests send --------------------------------------------------------------------------------- */

  private guests(): Kept[] {
    return [...this.participants.values()].filter(one => one !== this.me && one.state !== 'gone');
  }
  private byPeer(peer: string): Kept | undefined {
    return [...this.participants.values()].find(one => one.peer === peer && one.state !== 'gone');
  }
  private send(message: HostMessage, to?: string): void {
    if (to === undefined && !this.guests().length) {
      return;
    }
    this.wire.send(message, to);
  }
  private broadcastRoster(): void {
    this.send({ v: 1, t: 'roster', participants: this.roster() });
    this.changed();
  }

  private heard(raw: unknown, from: From): void {
    if (this.ended) {
      return;
    }
    if (otherVersion(raw)) {
      this.refuse(from.peer, 'version');
      return;
    }
    const message = guestMessage(raw);
    if (!message) {
      return;
    }
    const one = this.byPeer(from.peer);
    if (!one) {
      if (message.t === 'join') {
        void this.joining(message, from);
      }
      return;
    }
    if (one.user !== from.user) {
      return;
    }
    one.heardAt = this.now();
    if (one.state === 'away') {
      one.state = 'here';
      delete one.awaySince;
      this.broadcastRoster();
    }
    void this.act(one, message);
  }

  private refuse(peer: string, code: RefusedCode, message?: string): void {
    this.send(
      { v: 1, t: 'refused', code, message: message ?? perhaps(MESSAGES[code as keyof typeof MESSAGES]) ?? '' },
      peer,
    );
  }

  private async joining(message: Extract<GuestMessage, { t: 'join' }>, from: From): Promise<void> {
    const link = this.links.find(one => one.code === message.link);
    const valid = !!link && !link.ended && link.until > this.now() && !this.banned.has(from.user);
    if (!valid) {
      /* the same answer as a link that never was, later each time (FR-025) */
      const tries = this.wrong.get(from.user) ?? { count: 0 };
      this.wrong.set(from.user, tries);
      const ms = Math.min(FIRST_WAIT_MS * 2 ** tries.count, MOST_WAIT_MS);
      tries.count++;
      await this.wait(ms);
      this.refuse(from.peer, 'link');
      return;
    }
    if (this.guests().length >= MOST_GUESTS) {
      /* a guest that is away gives its place to one that comes, the one away longest first */
      const away = this.guests()
        .filter(one => one.state === 'away')
        .sort((one, other) => (one.awaySince ?? 0) - (other.awaySince ?? 0))[0];
      if (!away) {
        this.refuse(from.peer, 'full');
        return;
      }
      this.remove(away);
    }
    if (!('scope' in this.side) && !this.side.drawing()) {
      return;
    }
    /* a guest that comes back while it is away is the participant it was */
    let one = [...this.participants.values()].find(kept => kept.user === from.user && kept.state === 'away');
    if (one) {
      one.peer = from.peer;
      one.state = 'here';
      delete one.awaySince;
    } else {
      const taken = [...this.participants.values()].filter(kept => kept.state !== 'gone').map(kept => kept.avatar);
      one = {
        id: from.peer,
        peer: from.peer,
        user: from.user,
        name: message.name.trim(),
        avatar: this.avatars.next(taken),
        access: link.access,
        state: 'here',
        link: link.code,
        doing: {},
        heardAt: this.now(),
        sent: new Set(),
      };
      this.participants.set(one.id, one);
    }
    this.welcome(one);
    this.broadcastRoster();
    /* what the others are doing already, as what they marked before this one came, is told to it too */
    for (const other of this.participants.values()) {
      if (other !== one && other.state !== 'gone' && Object.keys(other.doing).length) {
        this.send({ v: 1, t: 'presence', by: other.id, ...other.doing }, one.peer);
      }
    }
  }

  /* the versions of the tools as the guests were told them last */
  private toolsTold = '';
  private toolsOf(): SharedTool[] {
    return [...(this.side.tools?.() ?? [])]
      .map(({ kind, version }) => ({ kind, version }))
      .sort((one, other) => one.kind.localeCompare(other.kind));
  }
  /* The project of the host's page may run another version of a tool now: the guests are told where one is another
     than they were told last, and each whose page has another leaves (guest.ts). */
  toolsNow(): void {
    if (this.ended || !this.side.tools) {
      return;
    }
    const tools = this.toolsOf();
    const now = JSON.stringify(tools);
    if (now === this.toolsTold) {
      return;
    }
    this.toolsTold = now;
    for (const one of this.guests()) {
      if (one.state !== 'gone') {
        this.send({ v: 1, t: 'tools', tools }, one.peer);
      }
    }
  }

  /* what the guests were told last of what was found */
  private findingsTold = '';
  /* What the checks found in what is shared may be another now: the guests are told where it is. */
  findingsNow(): void {
    const found = this.ended ? undefined : this.side.findings?.();
    if (!found) {
      return;
    }
    const now = JSON.stringify(found);
    if (now !== this.findingsTold) {
      this.findingsTold = now;
      this.send({ v: 1, t: 'findings', ...found });
    }
  }

  private welcome(one: Kept): void {
    this.welcomeDocuments(one);
    const found = this.side.findings?.();
    if (found) {
      this.send({ v: 1, t: 'findings', ...found }, one.peer);
    }
  }
  private welcomeDocuments(one: Kept): void {
    const side = this.side;
    if (side.tools) {
      /* first what the documents are made with, so that a page with another version of it shows none of them */
      const tools = this.toolsOf();
      this.toolsTold = JSON.stringify(tools);
      this.send({ v: 1, t: 'tools', tools }, one.peer);
    }
    if ('scope' in side) {
      /* the hierarchy, and then each of its documents */
      const items = side.scope.items();
      one.sent.clear();
      this.send(
        {
          v: 1,
          t: 'welcome',
          you: one.id,
          participants: this.roster(),
          document: '',
          trail: side.trail(),
          seq: this.seq,
          undo: '',
          redo: '',
          items,
        },
        one.peer,
      );
      this.documentsTo(one, items);
      return;
    }
    const now = side.drawing();
    if (!now) {
      return;
    }
    this.send(
      {
        v: 1,
        t: 'welcome',
        you: one.id,
        participants: this.roster(),
        document: side.form.welcomeText(now.identity, now.drawing),
        trail: side.trail(),
        seq: this.seq,
        ...this.labelsOf(one.id, ''),
      },
      one.peer,
    );
  }

  /* the most presences of a guest taken in one second */
  private readonly presences = new Map<string, { second: number; count: number }>();
  private async act(one: Kept, message: GuestMessage): Promise<void> {
    switch (message.t) {
      case 'join':
        return;
      case 'again':
        this.welcome(one);
        return;
      case 'leave':
        this.remove(one);
        return;
      case 'presence': {
        const second = Math.floor(this.now() / 1000);
        const seen = this.presences.get(one.id);
        if (seen?.second === second && seen.count >= PRESENCE_PER_SECOND) {
          return;
        }
        this.presences.set(one.id, { second, count: seen?.second === second ? seen.count + 1 : 1 });
        const { v: _v, t: _t, ...doing } = message;
        Object.assign(one.doing, doing);
        for (const other of this.guests()) {
          if (other !== one) {
            this.send({ v: 1, t: 'presence', by: one.id, ...doing }, other.peer);
          }
        }
        this.changed();
        return;
      }
      case 'patch':
        await this.inTurn(async () => {
          if (one.access === 'look') {
            this.refuse(one.peer, 'look');
            this.welcome(one);
            return;
          }
          const found = this.docSide(message.doc);
          /* a change of a document that is no longer shared is dropped; the items the guest is sent say so */
          if (!found) {
            return;
          }
          if (found.side.form.lookedAt) {
            this.refuse(one.peer, 'look');
            this.welcome(one);
            return;
          }
          const change = changeFrom(message.patch, found.side.form.lines);
          const now = found.side.drawing();
          if ('wrong' in change || !now) {
            this.refuse(one.peer, 'check', 'wrong' in change ? change.wrong : 'The drawing cannot be read.');
            this.welcome(one);
            return;
          }
          await this.carryOut(one, message.patch.label, found, now.drawing, change, true, message.id);
        });
        return;
      case 'ask':
        await this.answer(one, message);
        return;
      case 'undo':
      case 'redo':
        await this.inTurn(async () => {
          if (one.access === 'look') {
            this.refuse(one.peer, 'look');
            return;
          }
          const why = await this.undoOf(one, message.t === 'redo', message.doc);
          if (why) {
            this.refuse(one.peer, 'undo', why);
          }
        });
        return;
    }
  }

  /* how many questions of each guest are being answered */
  private readonly asking = new Map<string, number>();
  /* Answers what a guest asks to look at, in as many parts as its text takes. It waits for no change that is carried
     out, and none waits for it. */
  private async answer(one: Kept, { id, name, args, doc }: Extract<GuestMessage, { t: 'ask' }>): Promise<void> {
    const wrong = (why: string): void => {
      this.send({ v: 1, t: 'answer', id, part: 0, parts: 1, text: '', wrong: why.slice(0, 400) }, one.peer);
    };
    const under = this.asking.get(one.id) ?? 0;
    if (!this.side.asked || (this.scoped && !this.docSide(doc))) {
      wrong('The host does not share that.');
      return;
    }
    if (under >= MOST_ASKING) {
      wrong('Too much is asked of the host at once.');
      return;
    }
    this.asking.set(one.id, under + 1);
    try {
      const text = await this.side.asked(name, args, doc);
      const parts = Math.max(1, Math.ceil(text.length / ANSWER_PART));
      if (parts > MOST_PARTS) {
        wrong('That is too large to be sent.');
        return;
      }
      for (let part = 0; part < parts && !this.ended && one.state !== 'gone'; part++) {
        const said = text.slice(part * ANSWER_PART, (part + 1) * ANSWER_PART);
        this.send({ v: 1, t: 'answer', id, part, parts, text: said }, one.peer);
      }
    } catch (error) {
      wrong(error instanceof Error ? error.message : String(error));
    } finally {
      const left = (this.asking.get(one.id) ?? 1) - 1;
      if (left) {
        this.asking.set(one.id, left);
      } else {
        this.asking.delete(one.id);
      }
    }
  }

  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const next = this.turn.then(run, run);
    this.turn = next.catch(() => {
      /* nothing to do */
    });
    return next;
  }

  /* carries out a change of a participant on the drawing: kept as its step, written, and sent to everyone */
  private async carryOut(
    one: Kept,
    label: string,
    found: { key: string; side: DocSide },
    drawing: Shared,
    change: Change,
    asStep: boolean,
    of?: number,
  ): Promise<void> {
    if (isEmpty(change)) {
      if (of !== undefined) {
        this.welcome(one);
      }
      return;
    }
    const { form } = found.side;
    /* a change of an object the host holds otherwise by now is merged with it, where its kind merges (FR-036) */
    change = mergedChange(drawing, change, form.lines);
    if (asStep) {
      this.steps(found.key, form).did(one.id, label, drawing, change);
    }
    await found.side.write(applied(drawing, change, form.lines));
    this.patched(one, change, label, found, of);
  }

  private patched(one: Kept, change: Change, label: string, found: { key: string; side: DocSide }, of?: number): void {
    this.seq++;
    const patch = patchOf(change, label, found.side.form.lines);
    for (const guest of this.guests()) {
      this.send(
        {
          v: 1,
          t: 'patched',
          seq: this.seq,
          by: one.id,
          patch,
          ...(guest === one && of !== undefined ? { of } : {}),
          ...this.labelsOf(guest.id, found.key),
          ...this.ofDoc(found.key),
        },
        guest.peer,
      );
    }
    this.changed();
  }

  private async undoOf(one: Kept, redo: boolean, doc?: string): Promise<string | undefined> {
    const found = this.docSide(doc);
    const now = found?.side.drawing();
    if (!found || !now) {
      return 'The drawing cannot be read.';
    }
    const steps = this.steps(found.key, found.side.form);
    const taken = redo ? steps.redo(one.id, now.drawing) : steps.undo(one.id, now.drawing);
    if ('refused' in taken) {
      this.changed();
      if (one !== this.me) {
        this.patchedLabels(one, found.key);
      }
      return taken.refused;
    }
    await this.carryOut(one, taken.label, found, now.drawing, taken.change, false);
    return undefined;
  }
  /* tells a guest its own labels where nothing changed */
  private patchedLabels(one: Kept, key: string): void {
    if (!key) {
      this.welcome(one);
      return;
    }
    const found = this.docSide(key);
    const now = found?.side.drawing();
    if (!found || !now) {
      return;
    }
    this.send(
      {
        v: 1,
        t: 'document',
        doc: key,
        document: found.side.form.welcomeText(now.identity, now.drawing),
        ...this.labelsOf(one.id, key),
      },
      one.peer,
    );
  }

  /* ---- away and gone ------------------------------------------------------------------------------------- */

  private left(from: From): void {
    const one = this.byPeer(from.peer);
    if (!one || one === this.me) {
      return;
    }
    one.state = 'away';
    one.awaySince = this.now();
    this.broadcastRoster();
  }
  /* Looks at who is away: one away for longer than a minute is gone. The page calls it every few seconds. */
  tick(): void {
    for (const one of this.participants.values()) {
      if (one.state === 'away' && one.awaySince !== undefined && this.now() - one.awaySince > AWAY_MS) {
        this.remove(one);
      }
    }
  }
  private remove(one: Kept): void {
    one.state = 'gone';
    for (const steps of this.stepsOf.values()) {
      steps.forget(one.id);
    }
    this.participants.delete(one.id);
    for (const other of this.participants.values()) {
      if (other.doing.follows === one.id) {
        delete other.doing.follows;
      }
    }
    this.broadcastRoster();
  }
}

export { PROTOCOL_VERSION };
