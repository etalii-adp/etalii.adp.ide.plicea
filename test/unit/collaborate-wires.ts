/* Wires in memory for the tests of a collaboration (spec 102): the pages of one room, each with its peer and its key,
   that hear what is sent to them, in order, a turn later, as a data channel delivers. */
import type { From, Wire } from '../../src/core/storage/collaborate/channel';

type Handler<T extends unknown[]> = (...args: T) => void;

/* A room in memory where the wires of pages hear each other, as collaboration does over a relay. */
export class Room {
  private readonly wires = new Map<string, MemoryWire>();
  private next = 0;
  /* a page joins: the others hear it */
  join(user = `user${++this.next}`.padEnd(22, 'x')): MemoryWire {
    const wire = new MemoryWire(this, { peer: `peer${this.next}`, user });
    this.wires.set(wire.me.peer, wire);
    for (const other of this.wires.values()) {
      if (other !== wire) {
        other.joined(wire.me);
        wire.joined(other.me);
      }
    }
    return wire;
  }
  deliver(from: From, message: unknown, to?: string): void {
    const json = JSON.stringify(message);
    for (const wire of this.wires.values()) {
      if (wire.me.peer !== from.peer && (to === undefined || to === wire.me.peer)) {
        queueMicrotask(() => {
          wire.heard(JSON.parse(json), from);
        });
      }
    }
  }
  leave(wire: MemoryWire): void {
    this.wires.delete(wire.me.peer);
    for (const other of this.wires.values()) {
      other.left(wire.me);
    }
  }
}

/* A page's wire in a room in memory, which keeps every message it sent for a test to look at. */
export class MemoryWire implements Wire {
  /* every message this page sent, for a test to look at */
  readonly sent: Array<{ message: unknown; to?: string | undefined }> = [];
  private readonly messages: Array<Handler<[unknown, From]>> = [];
  private readonly joins: Array<Handler<[From]>> = [];
  private readonly leaves: Array<Handler<[From]>> = [];
  private readonly present: From[] = [];
  private readonly room: Room;
  readonly me: From;

  constructor(room: Room, me: From) {
    this.room = room;
    this.me = me;
  }
  self = (): Promise<From> => Promise.resolve(this.me);
  send(message: unknown, to?: string): void {
    this.sent.push({ message, to });
    this.room.deliver(this.me, message, to);
  }
  onMessage(handler: Handler<[unknown, From]>): void {
    this.messages.push(handler);
  }
  onJoin(handler: Handler<[From]>): void {
    this.joins.push(handler);
    for (const from of this.present) {
      handler(from);
    }
  }
  onLeave(handler: Handler<[From]>): void {
    this.leaves.push(handler);
  }
  onTrouble(): void {
    /* this room of a test has no trouble to tell of */
  }
  close(): Promise<void> {
    this.room.leave(this);
    return Promise.resolve();
  }
  heard(message: unknown, from: From): void {
    for (const handler of this.messages) {
      handler(message, from);
    }
  }
  joined(from: From): void {
    this.present.push(from);
    for (const handler of this.joins) {
      handler(from);
    }
  }
  left(from: From): void {
    for (const handler of this.leaves) {
      handler(from);
    }
  }
  /* a page that sends what it likes, as a guest's page someone changed would */
  raw(message: unknown, to: string): void {
    this.room.deliver(this.me, message, to);
  }
}

/* lets every message that is under way arrive */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) {
    await new Promise(done => setTimeout(done, 0));
  }
};
