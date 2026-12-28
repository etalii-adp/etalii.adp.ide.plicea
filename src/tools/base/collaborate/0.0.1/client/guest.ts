/* What a tool asks of a collaboration in the shared view (spec 102, contracts/tool-contract.md): the others and what
   they do, as the host tells this guest, what this guest does, sent to the host, and whom it follows. It offers no
   "Collaborate": a guest shares nothing (FR-006). */
import type { GuestCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Doing as Reported, Participant } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type {
  Collaborator,
  Doing,
  HostCollaborate,
  PageFollowing,
  Presence,
} from '../../../../../core/client/portal/tool/kit';
import type { Item } from '../../../../../core/client/portal/tool/kit';
import { collaborator, keptPlaces, reported, type KeptPlaces } from './presence';

/* A guest's view of who takes part in a collaboration: the participants, what each is doing, and who is followed. */
export class GuestPresence {
  private participants: readonly Participant[] = [];
  private readonly doings = new Map<string, Reported>();
  private following: string | null = null;
  private readonly listeners = new Set<() => void>();
  /* where the others look, as last answered */
  private kept: KeptPlaces | undefined;

  private readonly guest: Pick<GuestCollaboration, 'you' | 'access' | 'doing' | 'scoped'>;

  constructor(guest: Pick<GuestCollaboration, 'you' | 'access' | 'doing' | 'scoped'>) {
    this.guest = guest;
  }

  /* the host said who takes part, or what one of them does */
  roster(participants: readonly Participant[]): void {
    this.participants = participants;
    for (const id of this.doings.keys()) {
      if (!participants.some(one => one.id === id)) {
        this.doings.delete(id);
      }
    }
    if (this.following && !participants.some(one => one.id === this.following)) {
      this.following = null;
    }
    this.tell();
  }
  presence(by: string, doing: Reported): void {
    this.doings.set(by, { ...this.doings.get(by), ...doing });
    this.tell();
  }
  /* the access of this guest changed, or anything else the tool draws */
  changed(): void {
    this.tell();
  }
  private tell(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /* everybody, with what they do in a document: where a hierarchy is shared, only what they do in that one */
  private all(item: Item): Collaborator[] {
    return this.participants.map(one => {
      const doing = this.doings.get(one.id);
      return collaborator(one, !this.guest.scoped || doing?.doc === item.id ? doing : undefined, this.guest.you);
    });
  }
  /* what this page does, in the document it does it in where a hierarchy is shared */
  private of(item: Item, doing: Reported): Reported {
    return this.guest.scoped ? { ...doing, doc: item.id } : doing;
  }

  readonly collaborate: HostCollaborate = {
    offer: () => null,
    presence: (item): Presence | null => {
      const all = this.all(item);
      const me = all.find(one => one.me);
      if (!me) {
        return null;
      }
      const followed = this.following ? all.find(one => one.id === this.following && !one.me) : undefined;
      return {
        me,
        others: all.filter(one => !one.me),
        looks: this.guest.access === 'look',
        ...(followed ? { following: { id: followed.id, ...(followed.view ? { view: followed.view } : {}) } } : {}),
      };
    },
    report: (item, what: Doing) => {
      this.guest.doing(this.of(item, reported(what)));
    },
    follow: (item, id) => {
      if (this.following === id) {
        return;
      }
      this.following = id;
      this.guest.doing(this.of(item, { follows: id }));
      this.tell();
    },
    watch: (_item, changed) => {
      this.listeners.add(changed);
      return () => this.listeners.delete(changed);
    },
  };

  /* who looks where, where the host shares a hierarchy, and where this page is led when it follows another */
  readonly whereabouts: PageFollowing = {
    places: () => {
      const by = new Map<string, Collaborator[]>();
      if (this.guest.scoped) {
        for (const one of this.participants) {
          const doing = this.doings.get(one.id);
          if (one.id === this.guest.you || !doing?.doc) {
            continue;
          }
          by.set(doing.doc, [...(by.get(doing.doc) ?? []), collaborator(one, doing, this.guest.you)]);
        }
      }
      this.kept = keptPlaces(this.kept, by);
      return this.kept.places;
    },
    leads: item => {
      if (!this.guest.scoped || !this.following) {
        return undefined;
      }
      const doc = this.doings.get(this.following)?.doc;
      return doc && doc !== item.id ? doc : undefined;
    },
    watchAll: changed => {
      this.listeners.add(changed);
      return () => this.listeners.delete(changed);
    },
  };
}
