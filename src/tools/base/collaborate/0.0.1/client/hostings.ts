/* The collaborations a page has open. */
import { Hosting, type Page, sharesCompanions, sharesHierarchy } from './session';
import { ScopeHosting } from './scope-hosting';
import type { Item } from '../../../../../core/client/common/tool/kit';
import { sharedIdOf } from './documents';
import {
  type Connecting,
  DEFAULT_CONNECTING,
  DEFAULT_LINK_MINUTES,
  randomCode,
} from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { sharingReady } from '../service/forms';
import { nth } from '../../../../../core/platform/present';

/* a collaboration of a page: of one document, or of a hierarchy */
export type AnyHosting = Hosting | ScopeHosting;

/* The collaborations of a page, by the id of the document each shares, and what is told when one starts or stops. */
export class Hostings {
  private readonly running = new Map<string, AnyHosting>();
  private readonly listeners = new Map<string, Set<() => void>>();
  private readonly everyone = new Set<() => void>();

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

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
      return { hosting: before, link: before.address(nth(before.collaboration.links, 0)) };
    }
    /* how the documents are shared, where the page loads it when a collaboration first needs it */
    await sharingReady();
    const room = randomCode();
    const wire = await this.page.wire(room, connecting ?? DEFAULT_CONNECTING);
    /* a start asked twice while the first was connecting starts once */
    const meanwhile = this.started(item);
    if (meanwhile) {
      await wire.close();
      return { hosting: meanwhile, link: meanwhile.address(nth(meanwhile.collaboration.links, 0)) };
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
