/* The collaborations the host's page runs (spec 102): at most one a document (FR-004), each a HostCollaboration of the
   storage with what it needs of the page: the document as the content store holds it, held as its objects as the
   kind of the document shares it (a drawing of Scribbles, a mind map), a way to write it for the collaboration, which
   keeps no command of the history (research R8), and the breadcrumb of the document. A change of the document that the
   collaboration did not make, as one outside the IDE, reaches the guests too. Nothing here draws: the panel (panel.ts)
   and the presence a tool draws (presence.ts) read it. */
import { DEFAULT_CONNECTING, type Connecting, type Wire } from '../../../storage/collaborate/wire';
import { sharedFormOf, SHARED_KINDS, type SharedForm } from '../../../storage/collaborate/forms';
import {
  DEFAULT_LINK_MINUTES,
  HostCollaboration,
  type DocSide,
  type HostSide,
  type Link,
} from '../../../storage/collaborate/host';
import { linkTo, randomCode } from '../../../storage/collaborate/link';
import type { Shared } from '../../../storage/collaborate/patch';
import type { Crumb, EndedWhy, SharedItem } from '../../../storage/collaborate/protocol';
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import type { Item } from '../ide/types';

/* the kinds of item a collaboration shares: a Scribbles drawing (FR-001), a mind map, a causal loop diagram, and an
   area or a group with what is under it */
export const isShared = (kind: string): boolean => SHARED_KINDS.includes(kind);
/* whether an item is shared with what is under it: one that holds items, as an area or a group */
export const sharesHierarchy = (item: Item): boolean => isShared(item.kind) && !!item.children;
/* whether an item is shared with the items its document shows besides, as a map view with the GeoJSON data of its
   layers */
const sharesCompanions = (item: Item): boolean => !!sharedFormOf(item.kind)?.companions;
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
  /* an item the page knows, by its id */
  byId?(id: string): Item | undefined;
  /* tells the page that a document it holds may have changed; answers how to stop */
  onArrive(listener: () => void): () => void;
  /* draws the document again, once it changed */
  repaint(): void;
  /* a wire into a room; the connection is loaded once it is first asked for */
  wire(room: string, connecting: Connecting): Wire | Promise<Wire>;
  /* the address of the shared view */
  sharedView(): string;
  /* What a hierarchy that is shared needs besides: the children of an item that holds items, read and kept up to date
     while holder holds them, as far as they were read; the canvas of a level, with the places of the cards of the
     items named and the arrows between them; a way to write it; and a call whenever the page drew anything again. */
  children?(item: Item, holder: object): readonly Item[] | undefined;
  release?(holder: object): void;
  canvas?(level: Item, shown: ReadonlySet<string>): CanvasDocument;
  writeCanvas?(level: Item, before: CanvasDocument, after: CanvasDocument): Promise<void>;
  onChanged?(listener: () => void): () => void;
  /* A file of an item's level, as the page has it (undefined while it is on its way), and saving one over the version
     it was read as: what a document whose form shares files of its level needs (forms.ts, `files`). */
  file?(owner: Item, path: string): SharedFile | undefined;
  saveFile?(owner: Item, path: string, text: string, version: string): Promise<unknown>;
}
/* a file of a level as a collaboration reads it */
export interface SharedFile {
  text: string;
  version: string;
  /* why it is not shared as text: it is none, or it could not be read */
  notText: string;
  /* whether the page can save it */
  writable: boolean;
}
/* the most of the files of a level one document shares, in characters: what a message of the protocol can carry
   besides the rest; a file past it is shared as one whose text is not */
export const MOST_SHARED_FILES = 1_500_000;
/* a document with the files of its level it shares (forms.ts, `files`) */
interface WithFiles {
  text: unknown;
  files: Record<string, string | null>;
  /* the files the host's page cannot save, which nobody changes */
  unwritable: string[];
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
  /* the document with its files, as last made, which stays the same object while nothing of it changed */
  private withFiles: { key: string; doc: WithFiles } | undefined;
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
        const doc = this.docNow();
        if (doc === undefined) return undefined;
        return { identity: this.identity(), drawing: this.sharedOf(doc) };
      },
      write: async drawing => {
        const doc = this.form.docOf(drawing);
        this.seen = drawing;
        this.seenDoc = doc;
        if (this.form.files) await this.writeWithFiles(doc as WithFiles);
        else await this.page.write(this.item, doc);
        this.page.repaint();
      },
      trail: () => trailOf(this.item),
    };
    this.collaboration = new HostCollaboration(wire, side, name, room);
    const doc = this.docNow();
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

  /* The document as the page holds it, with the files of its level it shares where its form says them: undefined
     while any of it is on its way. A file past what a collaboration carries is shared as one whose text is not. */
  private docNow(): unknown {
    const doc = this.page.doc(this.item);
    if (doc === undefined || !this.form.files) return doc;
    const owner = this.item.parent;
    const files: Record<string, string | null> = {};
    const unwritable: string[] = [];
    if (owner && this.page.file) {
      let waiting = false;
      let size = 0;
      for (const path of this.form.files(doc, owner.files ?? [])) {
        const read = this.page.file(owner, path);
        if (read === undefined) {
          waiting = true;
          continue;
        }
        const shared = !read.notText && size + read.text.length <= MOST_SHARED_FILES;
        files[path] = shared ? read.text : null;
        if (!read.writable) unwritable.push(path);
        if (shared) size += read.text.length;
      }
      if (waiting) return undefined;
    }
    const key = JSON.stringify([doc, files, unwritable]);
    if (this.withFiles?.key !== key) this.withFiles = { key, doc: { text: doc, files, unwritable } };
    return this.withFiles.doc;
  }
  /* writes what a collaboration changed of a document with files: its own text, and each file another changed, saved
     over the version the page read it as */
  private async writeWithFiles(doc: WithFiles): Promise<void> {
    if (doc.text !== this.page.doc(this.item)) await this.page.write(this.item, doc.text);
    const owner = this.item.parent;
    if (!owner || !this.page.file || !this.page.saveFile) return;
    for (const [path, text] of Object.entries(doc.files)) {
      const read = this.page.file(owner, path);
      if (text === null || !read || read.notText || read.text === text) continue;
      await this.page.saveFile(owner, path, text, read.version);
    }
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
    const doc = this.docNow();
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

/* One collaboration of a hierarchy: an area or a group, the canvas of it and of each area and group under it, and every
   item under it whose tool collaborates, with the items above them, which a guest sees and cannot open. An item that
   is added under it, or taken away, is shown to the guests or taken from them; so is a rename or a move. */
export class ScopeHosting {
  readonly collaboration: HostCollaboration;
  following: string | null = null;
  /* the items a guest sees, as last sent, and the ones of them it opens, by id */
  private sentItems = '';
  private open = new Map<string, Item>();
  /* each document as the page held it when it was last seen, and its objects then */
  private readonly seen = new Map<string, { doc: unknown; shared: Shared }>();
  /* the documents that were written once with the ids their file lacked */
  private readonly rewritten = new Set<string>();
  private readonly unarrive: () => void;
  private readonly unchanged: () => void;
  private readonly ticking: ReturnType<typeof setInterval>;
  private looking = false;
  /* how many writes of the collaboration are on their way: what the page shows meanwhile is no change of its own */
  private writing = 0;
  /* called when the items that are shared changed, as when an item is added under the area: a document that is now
     shared shows who takes part in it */
  onItems: () => void = () => undefined;

  constructor(
    private root: Item,
    name: string,
    private readonly page: Page,
    wire: Wire,
    room: string,
  ) {
    const side: HostSide = {
      scope: { items: () => this.items(), doc: id => this.side(id) },
      trail: () => trailOf(this.root),
    };
    this.collaboration = new HostCollaboration(wire, side, name, room);
    this.items();
    /* a document whose file lacks the ids of its parts is written with them at once (sharedOf) */
    for (const [id, item] of this.open) {
      const doc = sharedFormOf(item.kind)?.rewrite ? this.docOf(item) : undefined;
      if (doc !== undefined) this.sharedOf(id, doc);
    }
    this.unarrive = this.page.onArrive(() => this.look());
    this.unchanged = this.page.onChanged?.(() => this.look()) ?? (() => undefined);
    this.ticking = setInterval(() => this.collaboration.tick(), TICK_MS);
    (this.ticking as { unref?: () => void }).unref?.();
  }

  /* the items of the hierarchy whose documents are shared */
  coveredIds(): string[] {
    return [this.root.id, ...this.open.keys()];
  }
  /* whether an item is one of the hierarchy that is shared */
  covers(item: Item | string): boolean {
    const id = typeof item === 'string' ? item : item.id;
    return id === this.root.id || this.open.has(id);
  }

  /* the items a guest sees: the path to the item that is shared, which it cannot open, and under it every item whose
     tool collaborates, with the ones that lead to them */
  private items(): SharedItem[] {
    const items: SharedItem[] = [];
    const open = new Map<string, Item>();
    const shared = (item: Item, parent: string, opens: boolean): SharedItem => ({
      id: item.id,
      parent,
      name: item.name,
      kind: item.kind,
      ...(item.icon ? { icon: item.icon } : {}),
      ...(item.colour ? { colour: item.colour } : {}),
      open: opens,
    });
    const above: Item[] = [];
    for (let at = this.root.parent; at; at = at.parent) above.unshift(at);
    above.forEach((item, at) => items.push(shared(item, at ? above[at - 1].id : '', false)));
    /* an item and what is under it, where any of it is shared: answers whether it is */
    const walk = (item: Item, parent: string): boolean => {
      const opens = isShared(item.kind);
      const children = item.children ? (this.page.children?.(item, this) ?? item.children) : undefined;
      const mine = shared(item, parent, opens);
      const at = items.push(mine);
      let any = false;
      for (const child of children ?? []) any = walk(child, item.id) || any;
      if (opens || any) {
        if (opens) open.set(item.id, item);
        return true;
      }
      items.splice(at - 1);
      return false;
    };
    walk(this.root, above.at(-1)?.id ?? '');
    /* the items the documents show besides, as the GeoJSON data of a map view, with the items above them */
    const listed = new Set(items.map(one => one.id));
    for (const item of [...open.values()]) {
      const companions = sharedFormOf(item.kind)?.companions;
      const doc = companions && this.page.doc(item);
      if (!companions || doc === undefined) continue;
      for (const id of companions(doc)) {
        const companion = this.page.byId?.(id);
        if (!companion || open.has(id) || !isShared(companion.kind)) continue;
        const path: Item[] = [];
        for (let at: Item | null = companion; at && !listed.has(at.id); at = at.parent) path.unshift(at);
        for (const one of path) {
          const opens = one === companion;
          items.push(shared(one, one.parent?.id ?? '', opens));
          listed.add(one.id);
          if (opens) open.set(one.id, one);
        }
        if (!path.includes(companion)) {
          /* listed already, above the item that is shared: it opens now */
          const at = items.findIndex(one => one.id === id);
          items[at] = { ...items[at], open: true };
          open.set(id, companion);
        }
      }
    }
    this.open = open;
    return items;
  }

  /* the side of a document of the hierarchy */
  private side(id: string): DocSide | undefined {
    const item = this.open.get(id);
    const form = item && sharedFormOf(item.kind);
    if (!item || !form) return undefined;
    return {
      form,
      drawing: () => {
        const now = this.open.get(id);
        const doc = now && this.docOf(now);
        if (!now || doc === undefined) return undefined;
        return { identity: { header: [], id, name: now.name, kind: form.fileKind }, drawing: this.sharedOf(id, doc) };
      },
      write: async drawing => {
        const now = this.open.get(id);
        if (!now) return;
        const doc = form.docOf(drawing);
        const before = this.seen.get(id)?.doc as CanvasDocument | undefined;
        this.seen.set(id, { doc, shared: drawing });
        this.writing++;
        try {
          if (now.children && this.page.writeCanvas)
            await this.page.writeCanvas(now, before ?? { places: [], flows: [], notes: [] }, doc as CanvasDocument);
          else await this.page.write(now, doc);
        } finally {
          this.writing--;
        }
        this.page.repaint();
        this.look();
      },
    };
  }
  /* the document of an item as the page holds it: its canvas, with the cards a guest sees, or its content */
  private docOf(item: Item): unknown {
    if (!item.children) return this.page.doc(item);
    const shown = new Set((this.page.children?.(item, this) ?? item.children).map(child => child.id));
    return this.page.canvas?.(item, shown);
  }
  /* the objects of a document, which keep what they were where the page's is the same */
  private sharedOf(id: string, doc: unknown): Shared {
    const was = this.seen.get(id);
    if (was && (was.doc === doc || JSON.stringify(was.doc) === JSON.stringify(doc))) return was.shared;
    const form = sharedFormOf(this.open.get(id)!.kind)!;
    const shared = form.sharedOf(doc, was?.shared);
    this.seen.set(id, { doc, shared });
    /* a document whose objects its file does not tell apart, as a map view whose layers have no ids, is written with
       them once, so that the host's own changes are known by them */
    if (!this.rewritten.has(id) && form.rewrite?.(doc)) {
      this.rewritten.add(id);
      void this.side(id)?.write(shared);
    }
    return shared;
  }

  /* The page drew again, or read something anew: what changed otherwise reaches the guests, as items or as the
     changes of a document; a shared item that was deleted ends the collaboration. */
  private look(): void {
    if (this.looking || this.writing || !this.collaboration.running) return;
    this.looking = true;
    try {
      const now = this.page.now(this.root);
      if (!now) {
        void this.stop('deleted');
        return;
      }
      this.root = now;
      const items = JSON.stringify(this.items());
      let arrived = false;
      for (const [id, item] of this.open) {
        const doc = this.docOf(item);
        if (doc === undefined) continue;
        const was = this.seen.get(id);
        if (!was) {
          this.sharedOf(id, doc);
          arrived = true;
          continue;
        }
        if (was.doc === doc) continue;
        const before = was.shared;
        const after = this.sharedOf(id, doc);
        if (after !== before) this.collaboration.outside(before, after, id);
      }
      for (const id of this.seen.keys()) if (!this.open.has(id)) this.seen.delete(id);
      if (items !== this.sentItems || arrived) {
        const told = items !== this.sentItems;
        this.sentItems = items;
        this.collaboration.itemsChanged();
        if (told) this.onItems();
      }
    } finally {
      this.looking = false;
    }
  }

  address(link: Link): string {
    return linkTo(this.page.sharedView(), {
      room: this.collaboration.room,
      link: link.code,
      host: this.collaboration.hostKey,
    });
  }

  async stop(why?: EndedWhy): Promise<void> {
    this.unarrive();
    this.unchanged();
    this.page.release?.(this);
    clearInterval(this.ticking);
    await this.collaboration.stop(why);
  }
}

/* a collaboration of a page: of one document, or of a hierarchy */
export type AnyHosting = Hosting | ScopeHosting;

/* The collaborations of a page, by the id of the document each shares, and what is told when one starts or stops. */
export class Hostings {
  private readonly running = new Map<string, AnyHosting>();
  private readonly listeners = new Map<string, Set<() => void>>();
  private readonly everyone = new Set<() => void>();

  constructor(private readonly page: Page) {}

  /* the collaboration an item is shared by: its own, or that of a hierarchy it is in */
  of(item: Item | string): AnyHosting | undefined {
    const id = typeof item === 'string' ? item : item.id;
    const own = this.running.get(id);
    if (own?.collaboration.running) return own;
    for (const hosting of this.running.values())
      if (hosting instanceof ScopeHosting && hosting.collaboration.running && hosting.covers(id)) return hosting;
    return undefined;
  }
  /* the collaboration that was started on an item itself */
  started(item: Item | string): AnyHosting | undefined {
    const hosting = this.running.get(typeof item === 'string' ? item : item.id);
    return hosting?.collaboration.running ? hosting : undefined;
  }

  /* starts sharing a document, with its first link (FR-002); answers the collaboration and the link */
  async start(
    item: Item,
    choice: { name: string; access: 'edit' | 'look'; minutes?: number },
    connecting?: Connecting,
  ): Promise<{ hosting: AnyHosting; link: string }> {
    const before = this.started(item);
    if (before) return { hosting: before, link: before.address(before.collaboration.links[0]) };
    const room = randomCode();
    const wire = await this.page.wire(room, connecting ?? DEFAULT_CONNECTING);
    /* a start asked twice while the first was connecting starts once */
    const meanwhile = this.started(item);
    if (meanwhile) {
      await wire.close();
      return { hosting: meanwhile, link: meanwhile.address(meanwhile.collaboration.links[0]) };
    }
    const hosting =
      sharesHierarchy(item) || sharesCompanions(item)
        ? new ScopeHosting(item, choice.name, this.page, wire, room)
        : new Hosting(item, choice.name, this.page, wire, room);
    this.running.set(item.id, hosting);
    if (hosting instanceof ScopeHosting) hosting.onItems = () => this.tell(item.id);
    const told = hosting.collaboration.watch(() => {
      if (!hosting.collaboration.running) {
        told();
        if (this.running.get(item.id) === hosting) this.running.delete(item.id);
      }
      this.tell(item.id);
    });
    await hosting.collaboration.ready;
    const first = hosting.collaboration.addLink(choice.access, choice.minutes ?? DEFAULT_LINK_MINUTES);
    if (hosting instanceof ScopeHosting) hosting.collaboration.itemsChanged();
    this.tell(item.id);
    return { hosting, link: hosting.address(first) };
  }

  /* stops sharing a document, or the hierarchy it is in */
  async stop(item: Item | string): Promise<void> {
    const asked = typeof item === 'string' ? item : item.id;
    const hosting = this.of(asked) ?? this.running.get(asked);
    const id = [...this.running].find(([, one]) => one === hosting)?.[0];
    if (!hosting || id === undefined) return;
    this.tell(id);
    this.running.delete(id);
    await hosting.stop();
    this.tell(id);
  }
  /* stops every collaboration of the page, as when the page is left or the person signs out (FR-034) */
  async stopAll(): Promise<void> {
    await Promise.all([...this.running.keys()].map(id => this.stop(id)));
  }

  /* what is shared now, and by how many: the same text as long as no document starts or stops being shared and
     nobody joins or leaves */
  summary(): string {
    return [...this.running]
      .filter(([, one]) => one.collaboration.running)
      .map(([id, one]) =>
        [id, one.collaboration.roster().length, one instanceof ScopeHosting ? one.coveredIds().join('+') : ''].join(
          ':',
        ),
      )
      .join();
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
    /* the items of a hierarchy that is shared are told with it */
    const hosting = this.running.get(id);
    const ids = new Set([id]);
    if (hosting instanceof ScopeHosting) for (const one of this.listeners.keys()) if (hosting.covers(one)) ids.add(one);
    for (const one of ids) for (const listener of this.listeners.get(one) ?? []) listener();
    for (const listener of this.everyone) listener();
  }
}

export { DEFAULT_CONNECTING };
