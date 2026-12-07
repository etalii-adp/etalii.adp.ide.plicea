/* The collaborations the host's page runs (spec 102): at most one a document (FR-004), each a HostCollaboration of the
   storage with what it needs of the page: the document as the content store holds it, held as its objects as the
   kind of the document shares it (a drawing of Scribbles, a mind map), a way to write it for the collaboration, which
   keeps no command of the history (research R8), and the breadcrumb of the document. A change of the document that the
   collaboration did not make, as one outside the IDE, reaches the guests too. Nothing here draws: the panel (panel.ts)
   and the presence a tool draws (presence.ts) read it. */
import { DEFAULT_CONNECTING, type Connecting, type Wire } from '../../../storage/collaborate/channel';
import { sharedFormOf, SHARED_KINDS, type SharedForm } from '../../../storage/collaborate/forms';
import { DEFAULT_LINK_MINUTES, HostCollaboration, type HostSide, type Link } from '../../../storage/collaborate/host';
import { linkTo, randomCode } from '../../../storage/collaborate/link';
import type { Shared } from '../../../storage/collaborate/patch';
import type { Crumb, EndedWhy } from '../../../storage/collaborate/protocol';
import type { Item } from '../ide/types';

/* the kinds of item a collaboration shares: a Scribbles drawing (FR-001) and a mind map */
export const isShared = (kind: string): boolean => SHARED_KINDS.includes(kind);
/* how often the host looks at who is away */
const TICK_MS = 5_000;

/* what a collaboration needs of the page that hosts it */
export interface Page {
  /* the document of an item as the page holds it: undefined while it is on its way */
  doc(item: Item): unknown;
  /* writes it for a collaboration, as no command of the history */
  write(item: Item, doc: unknown): Promise<void>;
  /* the item as it is now, which a rename or a move changed */
  now(item: Item): Item | undefined;
  /* tells the page that a document it holds may have changed; answers how to stop */
  onArrive(listener: () => void): () => void;
  /* draws the document again, once it changed */
  repaint(): void;
  /* a wire into a room; the connection is loaded once it is first asked for */
  wire(room: string, connecting: Connecting): Wire | Promise<Wire>;
  /* the address of the shared view */
  sharedView(): string;
}

/* A relay of one's own that an address names, as a test or a program on one network names one: the pages then meet
   there and not on the public relays, with no STUN server, as on one network (research R11). The signalling relays a
   host uses otherwise travel in its links, so that its guests meet it there. */
export const RELAY_PARAMETER = 'collaborate-relay';
export const RELAYS_PARAMETER = 'collaborate-relays';
const RELAY = /^wss?:\/\/[^\s,]+$/;
export function connectingOf(search: string): Connecting | undefined {
  const asked = new URLSearchParams(search);
  const relay = asked.get(RELAY_PARAMETER);
  if (relay && RELAY.test(relay)) return { ownRelays: [relay], stun: [] };
  const relays = (asked.get(RELAYS_PARAMETER) ?? '').split(',').filter(one => RELAY.test(one));
  return relays.length ? { relays, stun: [...DEFAULT_CONNECTING.stun] } : undefined;
}

/* how a collaboration connects, as a person or a deployment says it: each list empty and no TURN server leave the
   default in place (R11) */
export interface Collaborating {
  relays?: readonly string[];
  stun?: readonly string[];
  turn?: { url: string; username?: string; credential?: string };
}
/* What a host connects with: a relay of its own that its address names, else what the person set, else what the
   deployment set, else the defaults (R1, R2, R11). */
export function connectingFor(search: string, person?: Collaborating, deployed?: Collaborating): Connecting {
  const own = connectingOf(search);
  if (own?.ownRelays) return own;
  const first = <T>(of: (one: Collaborating) => readonly T[] | undefined): readonly T[] | undefined =>
    [person, deployed].map(one => (one ? of(one) : undefined)).find(list => list?.length);
  const relays = first(one => one.relays) ?? own?.relays;
  const turn = person?.turn?.url ? person.turn : deployed?.turn?.url ? deployed.turn : undefined;
  return {
    ...(relays ? { relays: [...relays] } : {}),
    stun: [...(first(one => one.stun) ?? DEFAULT_CONNECTING.stun)],
    ...(turn
      ? {
          turn: {
            urls: turn.url,
            ...(turn.username ? { username: turn.username } : {}),
            ...(turn.credential ? { credential: turn.credential } : {}),
          },
        }
      : {}),
  };
}
/* The address of the shared view a host's links open: with the relay of its own, or the signalling relays, that it
   connects with, which its guests need to meet it. Its STUN and TURN servers stay its own: a guest uses its own. */
export function sharedViewFor(view: string, connecting: Connecting): string {
  const url = new URL(view);
  url.search = '';
  if (connecting.ownRelays?.length) url.searchParams.set(RELAY_PARAMETER, connecting.ownRelays[0]);
  else if (connecting.relays?.length) url.searchParams.set(RELAYS_PARAMETER, connecting.relays.join(','));
  return url.href;
}

/* the path to an item from the root, as the breadcrumb of the shared view shows it (FR-007) */
export function trailOf(item: Item): Crumb[] {
  const path: Crumb[] = [];
  for (let at: Item | null = item; at; at = at.parent)
    path.unshift({
      name: at.name,
      kind: at.kind,
      ...(at.icon ? { icon: at.icon } : {}),
      ...(at.colour ? { colour: at.colour } : {}),
    });
  return path;
}

/* One collaboration of a document: the storage's collaboration, whom this page follows, and what stops it. */
export class Hosting {
  readonly collaboration: HostCollaboration;
  /* the participant this page follows, or null */
  following: string | null = null;
  /* how the document is shared */
  readonly form: SharedForm;
  /* the document as the page held it when it was last seen, and its objects then, so that what changed otherwise is
     known and the objects keep what the page's document does not hold, as the order of a node among its siblings */
  private seenDoc: unknown;
  private seen: Shared | undefined;
  private readonly unarrive: () => void;
  private readonly ticking: ReturnType<typeof setInterval>;

  constructor(
    private item: Item,
    name: string,
    private readonly page: Page,
    wire: Wire,
    room: string,
  ) {
    const form = sharedFormOf(item.kind);
    if (!form) throw new Error(`A ${item.kind} is not shared by a collaboration.`);
    this.form = form;
    const side: HostSide = {
      form: this.form,
      drawing: () => {
        const doc = this.page.doc(this.item);
        if (doc === undefined) return undefined;
        return { identity: this.identity(), drawing: this.sharedOf(doc) };
      },
      write: async drawing => {
        const doc = this.form.docOf(drawing);
        this.seen = drawing;
        this.seenDoc = doc;
        await this.page.write(this.item, doc);
        this.page.repaint();
      },
      trail: () => trailOf(this.item),
    };
    this.collaboration = new HostCollaboration(wire, side, name, room);
    const doc = this.page.doc(item);
    if (doc !== undefined) {
      const shared = this.sharedOf(doc);
      /* a document whose objects its file does not tell apart, as a mind map whose nodes have no ids, is written with
         them once, so that the host's own changes are known by them */
      if (this.form.rewrite?.(doc)) void side.write(shared);
    }
    this.unarrive = this.page.onArrive(() => this.arrived());
    this.ticking = setInterval(() => this.collaboration.tick(), TICK_MS);
    /* the look at who is away keeps no program running by itself */
    (this.ticking as { unref?: () => void }).unref?.();
  }

  private identity() {
    return { header: [], id: this.item.id, name: this.item.name, kind: this.form.fileKind };
  }
  /* the objects of the document as the page holds it, which keep what they were where the page's is the same */
  private sharedOf(doc: unknown): Shared {
    if (doc !== this.seenDoc || !this.seen) {
      this.seen = this.form.sharedOf(doc, this.seen);
      this.seenDoc = doc;
    }
    return this.seen;
  }

  /* The page read something anew: a document that another changed meanwhile is sent as it is now, and a document
     that was renamed or moved sends its new breadcrumb. */
  private arrived(): void {
    const now = this.page.now(this.item);
    /* the drawing was deleted: the collaboration ends, and the guests are told why (FR-034) */
    if (!now) {
      void this.stop('deleted');
      return;
    }
    if (now && (now.name !== this.item.name || now.parent?.id !== this.item.parent?.id)) {
      this.item = now;
      this.collaboration.trailChanged();
    } else if (now) this.item = now;
    const doc = this.page.doc(this.item);
    if (doc === undefined || !this.seen || doc === this.seenDoc) return;
    const before = this.seen;
    this.collaboration.outside(before, this.sharedOf(doc));
  }

  /* the link of a link of the collaboration, as the host gives it */
  address(link: Link): string {
    return linkTo(this.page.sharedView(), {
      room: this.collaboration.room,
      link: link.code,
      host: this.collaboration.hostKey,
    });
  }

  async stop(why?: EndedWhy): Promise<void> {
    this.unarrive();
    clearInterval(this.ticking);
    await this.collaboration.stop(why);
  }
}

/* The collaborations of a page, by the id of the document each shares, and what is told when one starts or stops. */
export class Hostings {
  private readonly running = new Map<string, Hosting>();
  private readonly listeners = new Map<string, Set<() => void>>();
  private readonly everyone = new Set<() => void>();

  constructor(private readonly page: Page) {}

  of(item: Item | string): Hosting | undefined {
    const hosting = this.running.get(typeof item === 'string' ? item : item.id);
    return hosting?.collaboration.running ? hosting : undefined;
  }

  /* starts sharing a document, with its first link (FR-002); answers the collaboration and the link */
  async start(
    item: Item,
    choice: { name: string; access: 'edit' | 'look'; minutes?: number },
    connecting?: Connecting,
  ): Promise<{ hosting: Hosting; link: string }> {
    const before = this.of(item);
    if (before) return { hosting: before, link: before.address(before.collaboration.links[0]) };
    const room = randomCode();
    const wire = await this.page.wire(room, connecting ?? DEFAULT_CONNECTING);
    /* a start asked twice while the first was connecting starts once */
    const meanwhile = this.of(item);
    if (meanwhile) {
      await wire.close();
      return { hosting: meanwhile, link: meanwhile.address(meanwhile.collaboration.links[0]) };
    }
    const hosting = new Hosting(item, choice.name, this.page, wire, room);
    this.running.set(item.id, hosting);
    const told = hosting.collaboration.watch(() => {
      if (!hosting.collaboration.running) {
        told();
        if (this.running.get(item.id) === hosting) this.running.delete(item.id);
      }
      this.tell(item.id);
    });
    await hosting.collaboration.ready;
    const first = hosting.collaboration.addLink(choice.access, choice.minutes ?? DEFAULT_LINK_MINUTES);
    this.tell(item.id);
    return { hosting, link: hosting.address(first) };
  }

  /* stops sharing a document */
  async stop(item: Item | string): Promise<void> {
    const id = typeof item === 'string' ? item : item.id;
    const hosting = this.running.get(id);
    if (!hosting) return;
    this.running.delete(id);
    await hosting.stop();
    this.tell(id);
  }
  /* stops every collaboration of the page, as when the page is left or the person signs out (FR-034) */
  async stopAll(): Promise<void> {
    await Promise.all([...this.running.keys()].map(id => this.stop(id)));
  }

  /* calls back whenever a document starts or stops being shared, or what is done in it changed */
  watch(item: Item, changed: () => void): () => void {
    const all = this.listeners.get(item.id) ?? new Set();
    this.listeners.set(item.id, all);
    all.add(changed);
    return () => all.delete(changed);
  }
  /* calls back whenever any document starts or stops being shared, or what is done in one changed */
  watchAll(changed: () => void): () => void {
    this.everyone.add(changed);
    return () => this.everyone.delete(changed);
  }
  private tell(id: string): void {
    for (const listener of this.listeners.get(id) ?? []) listener();
    for (const listener of this.everyone) listener();
  }
}

export { DEFAULT_CONNECTING };
