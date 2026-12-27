import type { Post } from './post.ts';
import type { Ticket } from './ticket.ts';

/** Who would love to come, in the order they asked. */
export class WaitingList {
  private readonly waiting: string[];
  private readonly post: Post;

  constructor(waiting: readonly string[], post: Post) {
    this.waiting = [...waiting];
    this.post = post;
  }

  tellFirst(ticket: Ticket): void {
    const first = this.waiting.shift();
    if (first) {
      this.post.send(first, `Seat ${ticket.seat} is free. Do you still want to come?`);
    }
  }
}
