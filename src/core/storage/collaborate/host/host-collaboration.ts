/* The side of a collaboration that shares: its guests, its links and what they change. */
import { AWAY_MS, type HostSide, type Kept, PRESENCE_PER_SECOND } from './host-side';
import { changeFrom } from '../patch';
import type { From, Wire } from '../wire';
import { randomCode } from '../link';
import { type GuestMessage, guestMessage, otherVersion } from '../protocol';
import { HostChanges } from './host-collaboration/host-changes';

/* A host's side of a collaboration: the links to the guests, who takes part, and the steps of each shared document. */
export class HostCollaboration extends HostChanges {
  private constructor(wire: Wire, side: HostSide, name: string, room: string) {
    super(wire, side, name, room);
  }
  /** Starts a collaboration on a wire: `ready` settles once the host is a participant of it. */
  static open(wire: Wire, side: HostSide, name: string, room: string = randomCode()): HostCollaboration {
    const host = new HostCollaboration(wire, side, name, room);
    host.joined = host.join();
    return host;
  }
  protected override heard(raw: unknown, from: From): void {
    if (this.ended) {
      return;
    }
    if (otherVersion(raw)) {
      this.refuse(from.peer, 'version');
      return;
    }
    const message = guestMessage(raw);
    if (!message) {
      return;
    }
    const one = this.byPeer(from.peer);
    if (!one) {
      if (message.t === 'join') {
        void this.joining(message, from);
      }
      return;
    }
    if (one.user !== from.user) {
      return;
    }
    one.heardAt = this.now();
    if (one.state === 'away') {
      one.state = 'here';
      delete one.awaySince;
      this.broadcastRoster();
    }
    void this.act(one, message);
  }
  /* The project of the host's page may run another version of a tool now: the guests are told where one is another
     than they were told last, and each whose page has another leaves (guest.ts). */
  toolsNow(): void {
    if (this.ended || !this.side.tools) {
      return;
    }
    const tools = this.toolsOf();
    const now = JSON.stringify(tools);
    if (now === this.toolsTold) {
      return;
    }
    this.toolsTold = now;
    for (const one of this.guests()) {
      if (one.state !== 'gone') {
        this.send({ v: 1, t: 'tools', tools }, one.peer);
      }
    }
  }
  /* What the checks found in what is shared may be another now: the guests are told where it is. */
  findingsNow(): void {
    const found = this.ended ? undefined : this.side.findings?.();
    if (!found) {
      return;
    }
    const now = JSON.stringify(found);
    if (now !== this.findingsTold) {
      this.findingsTold = now;
      this.send({ v: 1, t: 'findings', ...found });
    }
  }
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
        if (seen?.second === second && seen.count >= PRESENCE_PER_SECOND) {
          return;
        }
        this.presences.set(one.id, { second, count: seen?.second === second ? seen.count + 1 : 1 });
        const { v: _v, t: _t, ...doing } = message;
        Object.assign(one.doing, doing);
        for (const other of this.guests()) {
          if (other !== one) {
            this.send({ v: 1, t: 'presence', by: one.id, ...doing }, other.peer);
          }
        }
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
          const found = this.docSide(message.doc);
          /* a change of a document that is no longer shared is dropped; the items the guest is sent say so */
          if (!found) {
            return;
          }
          if (found.side.form.lookedAt) {
            this.refuse(one.peer, 'look');
            this.welcome(one);
            return;
          }
          const change = changeFrom(message.patch, found.side.form.lines);
          const now = found.side.drawing();
          if ('wrong' in change || !now) {
            this.refuse(one.peer, 'check', 'wrong' in change ? change.wrong : 'The drawing cannot be read.');
            this.welcome(one);
            return;
          }
          await this.carryOut(one, message.patch.label, found, now.drawing, change, true, message.id);
        });
        return;
      case 'ask':
        await this.answer(one, message);
        return;
      case 'undo':
      case 'redo':
        await this.inTurn(async () => {
          if (one.access === 'look') {
            this.refuse(one.peer, 'look');
            return;
          }
          const why = await this.undoOf(one, message.t === 'redo', message.doc);
          if (why) {
            this.refuse(one.peer, 'undo', why);
          }
        });
        return;
    }
  }
  /* ---- away and gone ------------------------------------------------------------------------------------- */

  protected override left(from: From): void {
    const one = this.byPeer(from.peer);
    if (!one || one === this.me) {
      return;
    }
    one.state = 'away';
    one.awaySince = this.now();
    this.broadcastRoster();
  }
  /* Looks at who is away: one away for longer than a minute is gone. The page calls it every few seconds. */
  tick(): void {
    for (const one of this.participants.values()) {
      if (one.state === 'away' && one.awaySince !== undefined && this.now() - one.awaySince > AWAY_MS) {
        this.remove(one);
      }
    }
  }
}
