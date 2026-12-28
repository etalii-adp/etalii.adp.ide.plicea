/* The files of the shared items, as text both sides change. */
import {
  type DocSide,
  type EndedWhy,
  HostCollaboration,
  type HostSide,
  type SharedItem,
  type Wire,
} from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/tool/kit';
import {
  MOST_PLAIN_TEXT,
  PLAIN_FILE,
  SharedDocuments,
  plainIdOf,
  saveShared,
  sharedIdOf,
  sharesPath,
} from '../documents';
import type { CanvasDocument, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { MOST_FILES_TEXT, type Page, TICK_MS, drawsCanvas, toolsOf, trailOf } from '../session';
import { sharedFormOf } from '../../service/forms';
import { answered } from '../asks';
import { present } from '../../../../../../core/platform/present';

/** The files of the shared items, as text both sides change. */
export abstract class ScopeFiles {
  protected abstract items(): SharedItem[];
  protected abstract docOf(item: Item): unknown;
  abstract stop(why?: EndedWhy): Promise<void>;
  readonly collaboration: HostCollaboration;
  following: string | null = null;
  /* the items a guest sees, as last sent, and the ones of them it opens, by id */
  private sentItems = '';
  protected open = new Map<string, Item>();
  /* the plain files a guest sees, by the ids they are shared by: the item each is under, and its path from there */
  protected readonly plain = new Map<string, { owner: Item; path: string }>();
  protected readonly documents: SharedDocuments;
  /* each document as the page held it when it was last seen, and its objects then */
  private readonly seen = new Map<string, { doc: unknown; shared: Shared }>();
  /* the documents that were written once with the ids their file lacked */
  private readonly rewritten = new Set<string>();
  protected readonly unarrive: () => void;
  protected readonly unchanged: () => void;
  protected readonly ticking: ReturnType<typeof setInterval>;
  private looking = false;
  /* how many writes of the collaboration are on their way: what the page shows meanwhile is no change of its own */
  private writing = 0;
  /* called when the items that are shared changed, as when an item is added under the area: a document that is now
     shared shows who takes part in it */
  onItems: () => void = () => undefined;
  protected root: Item;
  protected readonly page: Page;
  constructor(root: Item, name: string, page: Page, wire: Wire, room: string) {
    this.root = root;
    this.page = page;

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
  protected plainText = 0;
  /* The plain files under an item, as items a guest opens as text: each whose text the page read by now, that is one,
     and that is not too long. One that is on its way comes once it is here. */
  protected filesOf(owner: Item, most: number): SharedItem[] {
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
}
