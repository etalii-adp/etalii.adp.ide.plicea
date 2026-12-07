/* A collaboration at the host (spec 102, data-model.md, contracts/protocol.md): its links, its participants, the steps
   of each, and the drawing, which is changed here alone (FR-011). A guest's message is checked before anything is
   done with it (FR-047); a guest that may only look has every change refused here, whatever its page shows (FR-031).
   The page hands it the drawing as it is, a way to write it for the collaboration, and the breadcrumb; it hands the
   page what the others are doing. Nothing here draws or knows a network: it speaks through a Wire. */
import type { DocumentIdentity } from '../../service/disk/identity';
import type { ScribblesDocument } from '../documents';
import { Avatars } from './avatars';
import type { From, Wire } from './channel';
import { randomCode } from './link';
import type { SharedForm } from './forms';
import { applied, changeFrom, changeOf, isEmpty, patchOf, Steps, type Change, type Shared } from './patch';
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
}

/* what the host's page hands a collaboration */
export interface HostSide {
  /* how the document is shared: a drawing, a mind map (forms.ts) */
  form: SharedForm;
  /* the document as it is now, as its objects, with what identifies it; undefined where it cannot be read */
  drawing(): { identity: DocumentIdentity; drawing: Shared } | undefined;
  /* writes the document for the collaboration: as no command of the history (research R8) */
  write(drawing: Shared): Promise<void>;
  /* the names and kinds of the path to the document, from the root (FR-007) */
  trail(): Crumb[];
  /* the time now, in milliseconds; a test moves it on */
  now?(): number;
  /* waits a while; a test does not wait */
  wait?(ms: number): Promise<void>;
}

const MESSAGES = {
  link: 'This link is not valid. Ask for a new one.',
  version: 'This link was made by another version of Plicea. Open it again once both are the same version.',
  full: 'The collaboration is full.',
  look: 'You can only look at this drawing.',
};

export class HostCollaboration {
  readonly links: Link[] = [];
  private readonly participants = new Map<string, Kept>();
  private readonly avatars = new Avatars();
  private readonly steps: Steps;
  private readonly banned = new Set<string>();
  private readonly wrong = new Map<string, { count: number }>();
  private readonly listeners = new Set<() => void>();
  private seq = 0;
  private me!: Kept;
  private ended = false;
  /* the changes are carried out one after the other, each on what the one before left */
  private turn: Promise<unknown> = Promise.resolve();
  readonly ready: Promise<void>;

  constructor(
    private readonly wire: Wire,
    private readonly side: HostSide,
    name: string,
    /* the room the pages meet in, which the wire was made for */
    readonly room: string = randomCode(),
  ) {
    this.steps = new Steps(id => this.participants.get(id)?.name ?? 'someone', side.form.lines);
    wire.onMessage((message, from) => this.heard(message, from));
    wire.onLeave(from => this.left(from));
    this.ready = wire.self().then(self => {
      this.me = {
        id: self.peer,
        peer: self.peer,
        user: self.user,
        name,
        avatar: this.avatars.next([]),
        access: 'host',
        state: 'here',
        link: '',
        doing: {},
        heardAt: this.now(),
      };
      this.participants.set(self.peer, this.me);
    });
  }

  private now = (): number => this.side.now?.() ?? Date.now();
  private wait = (ms: number): Promise<void> =>
    this.side.wait ? this.side.wait(ms) : new Promise(done => setTimeout(done, ms));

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
    for (const listener of this.listeners) listener();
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
    if (link) link.ended = true;
    this.changed();
  }

  /* changes the access of a guest (FR-031) */
  setAccess(id: string, access: 'edit' | 'look'): void {
    const one = this.participants.get(id);
    if (!one || one === this.me) return;
    one.access = access;
    this.send({ v: 1, t: 'access', access }, one.peer);
    this.broadcastRoster();
  }
  /* disconnects a guest, which cannot come back by any link of this collaboration under its key (FR-032) */
  disconnect(id: string): void {
    const one = this.participants.get(id);
    if (!one || one === this.me) return;
    this.banned.add(one.user);
    this.send({ v: 1, t: 'ended', why: 'disconnected' }, one.peer);
    this.remove(one);
  }
  /* ends the collaboration for everyone, with why (FR-034) */
  async stop(why: EndedWhy = 'stopped'): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.send({ v: 1, t: 'ended', why });
    for (const link of this.links) link.ended = true;
    this.changed();
    await this.wire.close();
  }
  get running(): boolean {
    return !this.ended;
  }

  /* The host changed the document, from what it was to what it is to be, as the page holds it: one step of the
     host's, written and sent. */
  hostChanged(after: unknown, label: string): Promise<void> {
    return this.inTurn(async () => {
      const now = this.side.drawing();
      if (!now) return;
      const change = changeOf(now.drawing, this.side.form.sharedOf(after, now.drawing), this.side.form.lines);
      await this.carryOut(this.me, label, now.drawing, change, true);
    });
  }
  /* the host's own Undo and Redo of this document; says why where nothing is done */
  hostUndo(redo = false): Promise<string | undefined> {
    return this.inTurn(() => this.undoOf(this.me, redo));
  }
  /* the labels of the host's own Undo and Redo */
  hostLabels(): { undo: string; redo: string } {
    return this.steps.labels(this.me.id);
  }
  /* The drawing changed otherwise, as outside the IDE: what changed is sent, and is no step of anyone. */
  outside(before: Shared, after: Shared): void {
    const change = changeOf(before, after, this.side.form.lines);
    if (isEmpty(change)) return;
    this.steps.removedOutside(change.remove);
    this.seq++;
    for (const one of this.guests())
      this.send(
        {
          v: 1,
          t: 'patched',
          seq: this.seq,
          by: '',
          patch: patchOf(change, 'Change', this.side.form.lines),
          ...this.steps.labels(one.id),
        },
        one.peer,
      );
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
    if (to === undefined && !this.guests().length) return;
    this.wire.send(message, to);
  }
  private broadcastRoster(): void {
    this.send({ v: 1, t: 'roster', participants: this.roster() });
    this.changed();
  }

  private heard(raw: unknown, from: From): void {
    if (this.ended) return;
    if (otherVersion(raw)) {
      this.refuse(from.peer, 'version');
      return;
    }
    const message = guestMessage(raw);
    if (!message) return;
    const one = this.byPeer(from.peer);
    if (!one) {
      if (message.t === 'join') void this.joining(message, from);
      return;
    }
    if (one.user !== from.user) return;
    one.heardAt = this.now();
    if (one.state === 'away') {
      one.state = 'here';
      delete one.awaySince;
      this.broadcastRoster();
    }
    void this.act(one, message);
  }

  private refuse(peer: string, code: RefusedCode, message?: string): void {
    this.send({ v: 1, t: 'refused', code, message: message ?? MESSAGES[code as keyof typeof MESSAGES] ?? '' }, peer);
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
    const now = this.side.drawing();
    if (!now) return;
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
      };
      this.participants.set(one.id, one);
    }
    this.welcome(one);
    this.broadcastRoster();
    /* what the others are doing already, as what they marked before this one came, is told to it too */
    for (const other of this.participants.values())
      if (other !== one && other.state !== 'gone' && Object.keys(other.doing).length)
        this.send({ v: 1, t: 'presence', by: other.id, ...other.doing }, one.peer);
  }

  private welcome(one: Kept): void {
    const now = this.side.drawing();
    if (!now) return;
    this.send(
      {
        v: 1,
        t: 'welcome',
        you: one.id,
        participants: this.roster(),
        document: this.side.form.welcomeText(now.identity, now.drawing),
        trail: this.side.trail(),
        seq: this.seq,
        ...this.steps.labels(one.id),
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
        if (seen?.second === second && seen.count >= PRESENCE_PER_SECOND) return;
        this.presences.set(one.id, { second, count: seen?.second === second ? seen.count + 1 : 1 });
        const { v: _v, t: _t, ...doing } = message;
        Object.assign(one.doing, doing);
        for (const other of this.guests())
          if (other !== one) this.send({ v: 1, t: 'presence', by: one.id, ...doing }, other.peer);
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
          const change = changeFrom(message.patch, this.side.form.lines);
          const now = this.side.drawing();
          if ('wrong' in change || !now) {
            this.refuse(one.peer, 'check', 'wrong' in change ? change.wrong : 'The drawing cannot be read.');
            this.welcome(one);
            return;
          }
          await this.carryOut(one, message.patch.label, now.drawing, change, true, message.id);
        });
        return;
      case 'undo':
      case 'redo':
        await this.inTurn(async () => {
          if (one.access === 'look') {
            this.refuse(one.peer, 'look');
            return;
          }
          const why = await this.undoOf(one, message.t === 'redo');
          if (why) this.refuse(one.peer, 'undo', why);
        });
        return;
    }
  }

  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const next = this.turn.then(run, run);
    this.turn = next.catch(() => {});
    return next;
  }

  /* carries out a change of a participant on the drawing: kept as its step, written, and sent to everyone */
  private async carryOut(
    one: Kept,
    label: string,
    drawing: Shared,
    change: Change,
    asStep: boolean,
    of?: number,
  ): Promise<void> {
    if (isEmpty(change)) {
      if (of !== undefined) this.welcome(one);
      return;
    }
    if (asStep) this.steps.did(one.id, label, drawing, change);
    await this.side.write(applied(drawing, change, this.side.form.lines));
    this.patched(one, change, label, of);
  }

  private patched(one: Kept, change: Change, label: string, of?: number): void {
    this.seq++;
    const patch = patchOf(change, label, this.side.form.lines);
    for (const guest of this.guests())
      this.send(
        {
          v: 1,
          t: 'patched',
          seq: this.seq,
          by: one.id,
          patch,
          ...(guest === one && of !== undefined ? { of } : {}),
          ...this.steps.labels(guest.id),
        },
        guest.peer,
      );
    this.changed();
  }

  private async undoOf(one: Kept, redo: boolean): Promise<string | undefined> {
    const now = this.side.drawing();
    if (!now) return 'The drawing cannot be read.';
    const taken = redo ? this.steps.redo(one.id, now.drawing) : this.steps.undo(one.id, now.drawing);
    if ('refused' in taken) {
      this.changed();
      if (one !== this.me) this.patchedLabels(one);
      return taken.refused;
    }
    await this.carryOut(one, taken.label, now.drawing, taken.change, false);
    return undefined;
  }
  /* tells a guest its own labels where nothing changed */
  private patchedLabels(one: Kept): void {
    this.welcome(one);
  }

  /* ---- away and gone ------------------------------------------------------------------------------------- */

  private left(from: From): void {
    const one = this.byPeer(from.peer);
    if (!one || one === this.me) return;
    one.state = 'away';
    one.awaySince = this.now();
    this.broadcastRoster();
  }
  /* Looks at who is away: one away for longer than a minute is gone. The page calls it every few seconds. */
  tick(): void {
    for (const one of this.participants.values())
      if (one.state === 'away' && one.awaySince !== undefined && this.now() - one.awaySince > AWAY_MS) this.remove(one);
  }
  private remove(one: Kept): void {
    one.state = 'gone';
    this.steps.forget(one.id);
    this.participants.delete(one.id);
    for (const other of this.participants.values()) if (other.doing.follows === one.id) delete other.doing.follows;
    this.broadcastRoster();
  }
}

export { PROTOCOL_VERSION };
export type { ScribblesDocument };
