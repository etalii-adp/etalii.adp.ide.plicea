/* The collaborations the host's page runs (spec 102): at most one a document (FR-004), each a HostCollaboration of the
   storage with what it needs of the page: the document as the content store holds it, held as its objects as the
   kind of the document shares it (a drawing of Scribbles, a mind map), a way to write it for the collaboration, which
   keeps no command of the history (research R8), and the breadcrumb of the document. A change of the document that the
   collaboration did not make, as one outside the IDE, reaches the guests too. Nothing here draws: the panel (panel.ts)
   and the presence a tool draws (presence.ts) read it. */
import { answered } from './asks';
import { DEFAULT_CONNECTING, type Connecting, type Wire } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import { sharedFormOf, sharedKinds, sharingReady } from '../service/forms';
import {
  DEFAULT_LINK_MINUTES,
  HostCollaboration,
  type DocSide,
  type HostSide,
  type Link,
} from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkTo, randomCode } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Shared } from '../../../../ide/ide-collaboration/0.0.1/public';
import type { Crumb, EndedWhy, SharedItem, SharedTool } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { CanvasDocument } from '../../../../ide/ide-collaboration/0.0.1/public';
import type { Item, SharedPage } from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';
import {
  MOST_PLAIN_TEXT,
  PLAIN_FILE,
  plainIdOf,
  saveShared,
  sharedIdOf,
  SharedDocuments,
  sharesPath,
} from './documents';

export { MOST_SHARED_FILES } from './documents';

/* what a collaboration needs of the page that hosts it */
export type Page = SharedPage;

/* the kinds of item a collaboration shares: a Scribbles drawing (FR-001), a mind map, a causal loop diagram, and an
   area or a group with what is under it */
export const isShared = (kind: string): boolean => sharedKinds().includes(kind);
/* whether an item is shared with what is under it: one that holds items, as an area or a group */
/* whether the document of an item is its canvas: a level that holds items, not a file of a kind that holds some too */
const drawsCanvas = (item: Item): boolean => !!item.children && !!sharedFormOf(item.kind)?.canvas;
export const sharesHierarchy = (item: Item): boolean => isShared(item.kind) && !!item.children;
/* whether an item is shared with the items its document shows besides, as a map view with the GeoJSON data of its
   layers */
const sharesCompanions = (item: Item): boolean => !!sharedFormOf(item.kind)?.companions;
/* the most source files and plain files a hierarchy shares, and the most their texts are together, in characters: a guest
   is sent all of them when it joins. One past either is not shared. The plain files are fewer, since the page reads
   each of them again after every change. */
export const MOST_FILES = 400;
export const MOST_PLAIN = 200;
const MOST_FILES_TEXT = 6_000_000;
/* how often the host looks at who is away */
const TICK_MS = 5_000;

/* the version of the tool the host's project makes the documents of each of the kinds with, where the page knows it:
   what a guest is told before it is welcomed (HostSide, `tools`) */
function toolsOf(page: Page, kinds: readonly string[]): SharedTool[] {
  return [...new Set(kinds)].flatMap(kind => {
    const version = page.toolVersion?.(kind);
    return version ? [{ kind, version }] : [];
  });
}

/* the path to an item from the root, as the breadcrumb of the shared view shows it (FR-007) */
export function trailOf(item: Item): Crumb[] {
  const path: Crumb[] = [];
  for (let at: Item | null = item; at; at = at.parent) {
    path.unshift({
      name: at.name,
      kind: at.kind,
      ...(at.icon ? { icon: at.icon } : {}),
      ...(at.colour ? { colour: at.colour } : {}),
    });
  }
  return path;
}

/* tells the guests what the checks found whenever the page took something in; answers how to stop */
const findingsFollowed = (page: Page, collaboration: HostCollaboration): (() => void) =>
  page.onChanged?.(() => {
    collaboration.findingsNow();
  }) ?? (() => undefined);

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
  private readonly documents: SharedDocuments;
  private readonly unarrive: () => void;
  private readonly unchanged: () => void;
  private readonly ticking: ReturnType<typeof setInterval>;

  private constructor(
    private item: Item,
    name: string,
    private readonly page: Page,
    wire: Wire,
    room: string,
  ) {
    const form = sharedFormOf(item.kind);
    if (!form) {
      throw new Error(`A ${item.kind} is not shared by a collaboration.`);
    }
    this.form = form;
    this.documents = new SharedDocuments(page);
    const side: HostSide = {
      form: this.form,
      drawing: () => {
        const doc = this.docNow();
        if (doc === undefined) {
          return undefined;
        }
        return { identity: this.identity(), drawing: this.sharedOf(doc) };
      },
      write: drawing => this.write(drawing),
      trail: () => trailOf(this.item),
      tools: () => toolsOf(this.page, [this.item.kind]),
      asked: (name, args) => answered(this.page, this.item, { form: this.form, doc: this.docNow() }, name, args),
      findings: () => this.page.findings?.([this.item]),
    };
    this.collaboration = HostCollaboration.open(wire, side, name, room);
    this.unarrive = this.page.onArrive(() => {
      this.arrived();
    });
    this.unchanged = findingsFollowed(this.page, this.collaboration);
    this.ticking = setInterval(() => {
      this.collaboration.tick();
    }, TICK_MS);
    /* the look at who is away keeps no program running by itself */
    (this.ticking as { unref?: () => void }).unref?.();
  }
  /** Starts a collaboration of a document. A document whose objects its file does not tell apart, as a mind map whose
      nodes have no ids, is written with them once, so that the host's own changes are known by them. */
  static open(item: Item, name: string, page: Page, wire: Wire, room: string): Hosting {
    const hosting = new Hosting(item, name, page, wire, room);
    const doc = hosting.docNow();
    if (doc !== undefined) {
      const shared = hosting.sharedOf(doc);
      if (hosting.form.rewrite?.(doc)) {
        void hosting.write(shared);
      }
    }
    return hosting;
  }

  /* writes what a collaboration changed of the document, which the page then holds */
  private async write(drawing: Shared): Promise<void> {
    const doc = this.form.docOf(drawing);
    this.seen = drawing;
    this.seenDoc = doc;
    await this.documents.write(this.item, this.form, doc);
    this.page.redraw();
  }

  /* the document as the page holds it: undefined while any of it is on its way */
  private docNow(): unknown {
    return this.documents.read(this.item, this.form);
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
    /* the project may run another version of the document's tool now */
    this.collaboration.toolsNow();
    if (now && (now.name !== this.item.name || now.parent?.id !== this.item.parent?.id)) {
      this.item = now;
      this.collaboration.trailChanged();
    } else if (now) {
      this.item = now;
    }
    const doc = this.docNow();
    if (doc === undefined || !this.seen || doc === this.seenDoc) {
      return;
    }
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
    this.unchanged();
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
  /* the plain files a guest sees, by the ids they are shared by: the item each is under, and its path from there */
  private readonly plain = new Map<string, { owner: Item; path: string }>();
  private readonly documents: SharedDocuments;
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
    this.documents = new SharedDocuments(page);
    const side: HostSide = {
      scope: { items: () => this.items(), doc: id => this.side(id) },
      trail: () => trailOf(this.root),
      tools: () =>
        toolsOf(this.page, [
          this.root.kind,
          ...[...this.open.values()].map(item => item.kind),
          ...(this.plain.size ? [PLAIN_FILE] : []),
        ]),
      asked: async (name, args, doc) => {
        const item = this.open.get(doc ?? '');
        if (!item) {
          throw new Error('The host does not share that.');
        }
        const form = sharedFormOf(item.kind);
        return answered(this.page, item, { form, doc: form?.bytes && this.docOf(item) }, name, args);
      },
      findings: () => this.page.findings?.([...this.open.values()]),
    };
    this.collaboration = HostCollaboration.open(wire, side, name, room);
    this.items();
    /* a document whose file lacks the ids of its parts is written with them at once (sharedOf) */
    for (const [id, item] of this.open) {
      const doc = sharedFormOf(item.kind)?.rewrite ? this.docOf(item) : undefined;
      if (doc !== undefined) {
        this.sharedOf(id, doc);
      }
    }
    this.unarrive = this.page.onArrive(() => {
      this.look();
    });
    this.unchanged =
      this.page.onChanged?.(() => {
        this.look();
        this.collaboration.findingsNow();
      }) ?? (() => undefined);
    this.ticking = setInterval(() => {
      this.collaboration.tick();
    }, TICK_MS);
    (this.ticking as { unref?: () => void }).unref?.();
  }

  /* the items of the hierarchy whose documents are shared */
  coveredIds(): string[] {
    return [this.root.id, ...this.open.keys(), ...this.plain.keys()];
  }
  /* whether an item is one of the hierarchy that is shared */
  covers(item: Item | string): boolean {
    const id = typeof item === 'string' ? item : sharedIdOf(item);
    return id === this.root.id || this.open.has(id) || this.plain.has(id);
  }

  /* the items a guest sees: the path to the item that is shared, which it cannot open, and under it every item whose
     tool collaborates, with the ones that lead to them */
  private items(): SharedItem[] {
    const items: SharedItem[] = [];
    const open = new Map<string, Item>();
    let many = 0;
    const shared = (item: Item, parent: string, opens: boolean): SharedItem => ({
      id: item.id,
      parent,
      name: item.name,
      kind: item.kind,
      ...(item.icon ? { icon: item.icon } : {}),
      ...(item.colour ? { colour: item.colour } : {}),
      ...(opens && item.tools?.length ? { tools: [...item.tools] } : {}),
      open: opens,
    });
    const above: Item[] = [];
    for (let at = this.root.parent; at; at = at.parent) {
      above.unshift(at);
    }
    above.forEach((item, at) => items.push(shared(item, at ? above[at - 1].id : '', false)));
    /* an item and what is under it, where any of it is shared: answers whether it is */
    const walk = (item: Item, parent: string): boolean => {
      /* of the source files, as many as are shared: the ones past them are not */
      const counted = !!sharedFormOf(item.kind)?.many;
      const opens = isShared(item.kind) && !(counted && ++many > MOST_FILES);
      const children = item.children ? (this.page.children?.(item, this) ?? item.children) : undefined;
      const mine = shared(item, parent, opens);
      const at = items.push(mine);
      let any = false;
      for (const child of children ?? []) {
        any = walk(child, item.id) || any;
      }
      if (item.files?.length && isShared(PLAIN_FILE)) {
        const files = this.filesOf(item, Math.min(MOST_FILES - many, MOST_PLAIN - this.plain.size));
        many += files.length;
        items.push(...files);
        any ||= files.length > 0;
      }
      if (opens || any) {
        if (opens) {
          open.set(item.id, item);
        }
        return true;
      }
      items.splice(at - 1);
      return false;
    };
    this.plain.clear();
    this.plainText = 0;
    walk(this.root, above.at(-1)?.id ?? '');
    /* the items the documents show besides, as the GeoJSON data of a map view, with the items above them */
    const listed = new Set(items.map(one => one.id));
    for (const item of [...open.values()]) {
      const companions = sharedFormOf(item.kind)?.companions;
      const doc = companions && this.page.doc(item);
      if (!companions || doc === undefined) {
        continue;
      }
      for (const id of companions(doc)) {
        const companion = this.page.byId?.(id);
        if (!companion || open.has(id) || !isShared(companion.kind)) {
          continue;
        }
        const path: Item[] = [];
        for (let at: Item | null = companion; at && !listed.has(at.id); at = at.parent) {
          path.unshift(at);
        }
        for (const one of path) {
          const opens = one === companion;
          items.push(shared(one, one.parent?.id ?? '', opens));
          listed.add(one.id);
          if (opens) {
            open.set(one.id, one);
          }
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

  /* the files of an item that git ignores, by the item, with the files that were asked about; nothing while the answer
     is on its way, or where there was none: nothing of the item's files is shared then */
  private readonly ignored = new Map<string, { of: string; paths?: ReadonlySet<string> }>();
  private ignoredIn(owner: Item): ReadonlySet<string> | undefined {
    const files = (owner.files ?? []).filter(sharesPath);
    const of = files.join('\n');
    const held = this.ignored.get(owner.id);
    if (held?.of === of) {
      return held.paths;
    }
    /* a file that came is not shared before it was asked about; the others stay as they were */
    const before = held?.paths && held.of.split('\n');
    const asked: { of: string; paths?: ReadonlySet<string> } = {
      of,
      ...(held?.paths ? { paths: new Set([...held.paths, ...files.filter(path => !before?.includes(path))]) } : {}),
    };
    this.ignored.set(owner.id, asked);
    void (this.page.ignored?.(owner, files) ?? Promise.resolve([])).then(
      paths => {
        asked.paths = new Set(paths);
        this.look();
      },
      () => undefined,
    );
    return asked.paths;
  }

  /* how long the texts of the plain files that are shared are together */
  private plainText = 0;
  /* The plain files under an item, as items a guest opens as text: each whose text the page read by now, that is one,
     and that is not too long. One that is on its way comes once it is here. */
  private filesOf(owner: Item, most: number): SharedItem[] {
    const items: SharedItem[] = [];
    const ignored = this.ignoredIn(owner);
    for (const path of ignored ? (owner.files ?? []) : []) {
      if (items.length >= most) {
        break;
      }
      const read = sharesPath(path) && !ignored?.has(path) ? this.page.file?.(owner, path) : undefined;
      if (!read || read.notText || !read.version || read.text.length > MOST_PLAIN_TEXT) {
        continue;
      }
      this.plainText += read.text.length;
      if (this.plainText > MOST_FILES_TEXT) {
        break;
      }
      const id = plainIdOf(owner.id, path);
      this.plain.set(id, { owner, path });
      items.push({ id, parent: owner.id, name: path, kind: PLAIN_FILE, open: true });
    }
    return items;
  }
  /* the side of a plain file: its text, saved over the version the page holds */
  private plainSide(id: string): DocSide | undefined {
    const form = this.plain.has(id) ? sharedFormOf(PLAIN_FILE) : undefined;
    return (
      form && {
        form,
        drawing: () => {
          const file = this.plain.get(id);
          const text = this.plainNow(id);
          return file && text !== undefined
            ? { identity: { header: [], id, name: file.path, kind: form.fileKind }, drawing: this.sharedOf(id, text) }
            : undefined;
        },
        write: async drawing => {
          const file = this.plain.get(id);
          if (!file) {
            return;
          }
          const text = form.docOf(drawing) as string;
          this.seen.set(id, { doc: text, shared: drawing });
          this.writing++;
          try {
            await saveShared(this.page, file.owner, file.path, text);
          } finally {
            this.writing--;
          }
          this.page.redraw();
          this.look();
        },
      }
    );
  }
  /* the text of a plain file as the page holds it */
  private plainNow(id: string): string | undefined {
    const file = this.plain.get(id);
    const read = file && this.page.file?.(file.owner, file.path);
    return read && !read.notText ? read.text : undefined;
  }

  /* the side of a document of the hierarchy */
  private side(id: string): DocSide | undefined {
    if (this.plain.has(id)) {
      return this.plainSide(id);
    }
    const item = this.open.get(id);
    const form = item && sharedFormOf(item.kind);
    if (!item || !form) {
      return undefined;
    }
    return {
      form,
      drawing: () => {
        const now = this.open.get(id);
        const doc = now && this.docOf(now);
        if (!now || doc === undefined) {
          return undefined;
        }
        return { identity: { header: [], id, name: now.name, kind: form.fileKind }, drawing: this.sharedOf(id, doc) };
      },
      write: async drawing => {
        const now = this.open.get(id);
        if (!now) {
          return;
        }
        const doc = form.docOf(drawing);
        const before = this.seen.get(id)?.doc as CanvasDocument | undefined;
        this.seen.set(id, { doc, shared: drawing });
        this.writing++;
        try {
          if (drawsCanvas(now) && this.page.writeCanvas) {
            await this.page.writeCanvas(now, before ?? { places: [], flows: [], notes: [] }, doc as CanvasDocument);
          } else {
            await this.documents.write(now, form, doc);
          }
        } finally {
          this.writing--;
        }
        this.page.redraw();
        this.look();
      },
    };
  }
  /* the document of an item as the page holds it: its canvas, with the cards a guest sees, or its content */
  private docOf(item: Item): unknown {
    if (!item.children || !drawsCanvas(item)) {
      const form = sharedFormOf(item.kind);
      /* a level that holds nothing, as a link that leads nowhere, has no canvas to share */
      return form && !form.canvas ? this.documents.read(item, form) : undefined;
    }
    const shown = new Set((this.page.children?.(item, this) ?? item.children).map(child => child.id));
    return this.page.canvas?.(item, shown);
  }
  /* the objects of a document, which keep what they were where the page's is the same */
  private sharedOf(id: string, doc: unknown): Shared {
    const was = this.seen.get(id);
    if (was && (was.doc === doc || JSON.stringify(was.doc) === JSON.stringify(doc))) {
      return was.shared;
    }
    const kind = this.plain.has(id) ? PLAIN_FILE : present(this.open.get(id), 'this.open.get(id)').kind;
    const form = present(sharedFormOf(kind), 'the form of a shared document');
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
    if (this.looking || this.writing || !this.collaboration.running) {
      return;
    }
    this.looking = true;
    try {
      const now = this.page.now(this.root);
      if (!now) {
        void this.stop('deleted');
        return;
      }
      this.root = now;
      this.collaboration.toolsNow();
      const items = JSON.stringify(this.items());
      let arrived = false;
      for (const id of [...this.open.keys(), ...this.plain.keys()]) {
        const item = this.open.get(id);
        const doc = item ? this.docOf(item) : this.plainNow(id);
        if (doc === undefined) {
          continue;
        }
        const was = this.seen.get(id);
        if (!was) {
          this.sharedOf(id, doc);
          arrived = true;
          continue;
        }
        if (was.doc === doc) {
          continue;
        }
        const before = was.shared;
        const after = this.sharedOf(id, doc);
        if (after !== before) {
          this.collaboration.outside(before, after, id);
        }
      }
      for (const id of this.seen.keys()) {
        if (!this.open.has(id) && !this.plain.has(id)) {
          this.seen.delete(id);
        }
      }
      if (items !== this.sentItems || arrived) {
        const told = items !== this.sentItems;
        this.sentItems = items;
        this.collaboration.itemsChanged();
        if (told) {
          this.onItems();
        }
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
    const id = typeof item === 'string' ? item : sharedIdOf(item);
    const own = this.running.get(id);
    if (own?.collaboration.running) {
      return own;
    }
    for (const hosting of this.running.values()) {
      if (hosting instanceof ScopeHosting && hosting.collaboration.running && hosting.covers(id)) {
        return hosting;
      }
    }
    return undefined;
  }
  /* the collaborations of hierarchies that run now */
  scoped(): ScopeHosting[] {
    return [...this.running.values()].filter(
      (one): one is ScopeHosting => one instanceof ScopeHosting && one.collaboration.running,
    );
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
    if (before) {
      return { hosting: before, link: before.address(before.collaboration.links[0]) };
    }
    /* how the documents are shared, where the page loads it when a collaboration first needs it */
    await sharingReady();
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
        : Hosting.open(item, choice.name, this.page, wire, room);
    this.running.set(item.id, hosting);
    if (hosting instanceof ScopeHosting) {
      hosting.onItems = () => {
        this.tell(item.id);
      };
    }
    const told = hosting.collaboration.watch(() => {
      if (!hosting.collaboration.running) {
        told();
        if (this.running.get(item.id) === hosting) {
          this.running.delete(item.id);
        }
      }
      this.tell(item.id);
    });
    await hosting.collaboration.ready;
    const first = hosting.collaboration.addLink(choice.access, choice.minutes ?? DEFAULT_LINK_MINUTES);
    if (hosting instanceof ScopeHosting) {
      hosting.collaboration.itemsChanged();
    }
    this.tell(item.id);
    return { hosting, link: hosting.address(first) };
  }

  /* stops sharing a document, or the hierarchy it is in */
  async stop(item: Item | string): Promise<void> {
    const asked = typeof item === 'string' ? item : item.id;
    const hosting = this.of(asked) ?? this.running.get(asked);
    const id = [...this.running].find(([, one]) => one === hosting)?.[0];
    if (!hosting || id === undefined) {
      return;
    }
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
  /* tells whoever watches an item, and whoever watches every one, that something of it changed */
  tell(id: string): void {
    /* the items of a hierarchy that is shared are told with it */
    const hosting = this.running.get(id);
    const ids = new Set([id]);
    if (hosting instanceof ScopeHosting) {
      for (const one of this.listeners.keys()) {
        if (hosting.covers(one)) {
          ids.add(one);
        }
      }
    }
    for (const one of ids) {
      for (const listener of this.listeners.get(one) ?? []) {
        listener();
      }
    }
    for (const listener of this.everyone) {
      listener();
    }
  }
}
