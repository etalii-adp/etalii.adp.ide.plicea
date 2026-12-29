/* The collaborations the host's page runs (spec 102): at most one a document (FR-004), each a HostCollaboration of the
   storage with what it needs of the page: the document as the content store holds it, held as its objects as the
   kind of the document shares it (a drawing of Scribbles, a mind map), a way to write it for the collaboration, which
   keeps no command of the history (research R8), and the breadcrumb of the document. A change of the document that the
   collaboration did not make, as one outside the IDE, reaches the guests too. Nothing here draws: the panel (panel.ts)
   and the presence a tool draws (presence.ts) read it. */
import type { KindName } from '../../../../../core/platform/shapes';
import type { Item, SharedPage } from '../../../../../core/client/portal/tool/kit';
import { sharedFormOf, sharedKinds } from '../service/forms';
import {
  type Crumb,
  type EndedWhy,
  HostCollaboration,
  type HostSide,
  type Link,
  type SharedTool,
  type Wire,
  linkTo,
} from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Shared, SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import { SharedDocuments } from './documents';
import { answered } from './asks';

export { MOST_SHARED_FILES } from './documents';

/* what a collaboration needs of the page that hosts it */
export type Page = SharedPage;

/* the kinds of item a collaboration shares: a Scribbles drawing (FR-001), a mind map, a causal loop diagram, and an
   area or a group with what is under it */
export const isShared = (kind: string): boolean => sharedKinds().includes(kind);
/* whether an item is shared with what is under it: one that holds items, as an area or a group */
/* whether the document of an item is its canvas: a level that holds items, not a file of a kind that holds some too */
export const drawsCanvas = (item: Item): boolean => !!item.children && !!sharedFormOf(item.kind)?.canvas;
export const sharesHierarchy = (item: Item): boolean => isShared(item.kind) && !!item.children;
/* whether an item is shared with the items its document shows besides, as a map view with the GeoJSON data of its
   layers */
export const sharesCompanions = (item: Item): boolean => !!sharedFormOf(item.kind)?.companions;
/* the most source files and plain files a hierarchy shares, and the most their texts are together, in characters: a guest
   is sent all of them when it joins. One past either is not shared. The plain files are fewer, since the page reads
   each of them again after every change. */
export const MOST_FILES = 400;
export const MOST_PLAIN = 200;
export const MOST_FILES_TEXT = 6_000_000;
/* how often the host looks at who is away */
export const TICK_MS = 5_000;

/* the version of the tool the host's project makes the documents of each of the kinds with, where the page knows it:
   what a guest is told before it is welcomed (HostSide, `tools`) */
export function toolsOf(page: Page, kinds: readonly string[]): SharedTool[] {
  return [...new Set(kinds)].flatMap(kind => {
    const version = page.toolVersion?.(kind as KindName);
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

  private item: Item;
  private readonly page: Page;

  private constructor(item: Item, name: string, page: Page, wire: Wire, room: string) {
    this.item = item;
    this.page = page;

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
    if (now.name !== this.item.name || now.parent?.id !== this.item.parent?.id) {
      this.item = now;
      this.collaboration.trailChanged();
    } else {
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
