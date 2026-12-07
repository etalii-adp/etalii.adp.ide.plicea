/* What a tool asks of a collaboration in the shared view (spec 102, contracts/tool-contract.md): the others and what
   they do, as the host tells this guest, what this guest does, sent to the host, and whom it follows. It offers no
   "Collaborate": a guest shares nothing (FR-006). */
import type { GuestCollaboration } from '../../../storage/collaborate/guest';
import type { Doing as Reported, Participant } from '../../../storage/collaborate/protocol';
import type { Collaborator, Doing, HostCollaborate, Presence } from '../tool/contract';
import { collaborator, reported } from './presence';

export class GuestPresence {
  private participants: readonly Participant[] = [];
  private readonly doings = new Map<string, Reported>();
  private following: string | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly guest: Pick<GuestCollaboration, 'you' | 'access' | 'doing'>) {}

  /* the host said who takes part, or what one of them does */
  roster(participants: readonly Participant[]): void {
    this.participants = participants;
    for (const id of this.doings.keys()) if (!participants.some(one => one.id === id)) this.doings.delete(id);
    if (this.following && !participants.some(one => one.id === this.following)) this.following = null;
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
    for (const listener of this.listeners) listener();
  }

  private all(): Collaborator[] {
    return this.participants.map(one => collaborator(one, this.doings.get(one.id), this.guest.you));
  }

  readonly collaborate: HostCollaborate = {
    offer: () => null,
    presence: (): Presence | null => {
      const all = this.all();
      const me = all.find(one => one.me);
      if (!me) return null;
      const followed = this.following ? all.find(one => one.id === this.following && !one.me) : undefined;
      return {
        me,
        others: all.filter(one => !one.me),
        looks: this.guest.access === 'look',
        ...(followed ? { following: { id: followed.id, ...(followed.view ? { view: followed.view } : {}) } } : {}),
      };
    },
    report: (_item, what: Doing) => this.guest.doing(reported(what)),
    follow: (_item, id) => {
      if (this.following === id) return;
      this.following = id;
      this.guest.doing({ follows: id });
      this.tell();
    },
    watch: (_item, changed) => {
      this.listeners.add(changed);
      return () => this.listeners.delete(changed);
    },
  };
}
