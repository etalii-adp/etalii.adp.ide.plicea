/* The links a host shares, and the guests that came through them. */
import { DEFAULT_LINK_MINUTES, type DocSide, type HostSide, type Kept, type Link } from '../host-side';
import { Avatars } from '../../avatars';
import { Steps } from '../../patch';
import type { From, Wire } from '../../wire';
import type { SharedForm } from '../../../../platform/service/sharing';
import type { Doing, EndedWhy, HostMessage, Participant, SharedItem, SharedTool } from '../../protocol';
import { randomCode } from '../../link';
import { ignored } from '../../../../log';

/** The links a host shares, and the guests that came through them. */
export abstract class HostLinks {
  protected abstract heard(raw: unknown, from: From): void;
  protected abstract left(from: From): void;
  readonly links: Link[] = [];
  protected readonly participants = new Map<string, Kept>();
  protected readonly avatars = new Avatars();
  /* the steps of each document, by its id ('' where one document is shared) */
  protected readonly stepsOf = new Map<string, Steps>();
  protected readonly banned = new Set<string>();
  protected readonly wrong = new Map<string, { count: number }>();
  private readonly listeners = new Set<() => void>();
  protected seq = 0;
  protected me!: Kept;
  protected ended = false;
  /* the changes are carried out one after the other, each on what the one before left */
  private turn: Promise<unknown> = Promise.resolve();
  protected joined: Promise<void> = Promise.resolve();
  private readonly wire: Wire;
  protected readonly side: HostSide;
  private readonly name: string;
  /* the room the pages meet in, which the wire was made for */
  readonly room: string;
  protected constructor(wire: Wire, side: HostSide, name: string, room: string) {
    this.wire = wire;
    this.side = side;
    this.name = name;
    this.room = room;

    wire.onMessage((message, from) => {
      this.heard(message, from);
    });
    wire.onLeave(from => {
      this.left(from);
    });
  }
  /** settles once the host is the first participant */
  get ready(): Promise<void> {
    return this.joined;
  }
  protected async join(): Promise<void> {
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
  protected readonly now = (): number => this.side.now?.() ?? Date.now();
  protected readonly wait = (ms: number): Promise<void> =>
    this.side.wait ? this.side.wait(ms) : new Promise(done => setTimeout(done, ms));
  /* whether a hierarchy is shared, and not one document */
  get scoped(): boolean {
    return 'scope' in this.side;
  }
  /* The side of a document, by the id of its item: the one document where one is shared, whatever is named; in a
     shared hierarchy the one named, where it is an item a guest opens. */
  protected docSide(doc?: string): { key: string; side: DocSide } | undefined {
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
  protected steps(key: string, form: SharedForm): Steps {
    let steps = this.stepsOf.get(key);
    if (!steps) {
      steps = new Steps(id => this.participants.get(id)?.name ?? 'someone', form.lines);
      this.stepsOf.set(key, steps);
    }
    return steps;
  }
  protected labelsOf(id: string, key: string): { undo: string; redo: string } {
    return this.stepsOf.get(key)?.labels(id) ?? { undo: '', redo: '' };
  }
  /* the doc a message is of, where a hierarchy is shared */
  protected readonly ofDoc = (key: string): { doc?: string } => (key ? { doc: key } : {});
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
  protected changed(): void {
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
  /* the documents of the shared hierarchy a guest does not hold yet, where they are there */
  protected documentsTo(one: Kept, items: readonly SharedItem[]): void {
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
  /* ---- what the guests send --------------------------------------------------------------------------------- */

  protected guests(): Kept[] {
    return [...this.participants.values()].filter(one => one !== this.me && one.state !== 'gone');
  }
  protected send(message: HostMessage, to?: string): void {
    if (to === undefined && !this.guests().length) {
      return;
    }
    this.wire.send(message, to);
  }
  protected broadcastRoster(): void {
    this.send({ v: 1, t: 'roster', participants: this.roster() });
    this.changed();
  }
  /* the versions of the tools as the guests were told them last */
  protected toolsTold = '';
  protected toolsOf(): SharedTool[] {
    return [...(this.side.tools?.() ?? [])]
      .map(({ kind, version }) => ({ kind, version }))
      .sort((one, other) => one.kind.localeCompare(other.kind));
  }
  /* what the guests were told last of what was found */
  protected findingsTold = '';
  protected welcome(one: Kept): void {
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
  protected readonly presences = new Map<string, { second: number; count: number }>();
  /* how many questions of each guest are being answered */
  protected readonly asking = new Map<string, number>();
  protected inTurn<T>(run: () => Promise<T>): Promise<T> {
    const next = this.turn.then(run, run);
    this.turn = next.catch(ignored('collaborate/host'));
    return next;
  }
  protected remove(one: Kept): void {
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
