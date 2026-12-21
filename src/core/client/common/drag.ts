/* A press that may become a drag, the same wherever something is dragged: what holds the pointer, how far it has to move
   before it counts as dragging, and when a click is the second one on the same thing. What is dragged, and what a drag
   does, is up to the one that follows it. */

/* how far the pointer moves, in pixels, before a press is a drag and no longer a click */
export const SLACK = 4;
/* whether the pointer is still where it was pressed, give or take */
export const still = (dx: number, dy: number, slack = SLACK): boolean => Math.hypot(dx, dy) < slack;

/* The presses that something on a plane took for itself, as an element that is dragged to another place: the plane
   under it is not dragged along by them. Whoever takes a press says so before it reaches the plane. */
const taken = new WeakSet<Event>();
export const take = (event: Event): void => void taken.add(event);
export const isTaken = (event: Event): boolean => taken.has(event);

/* what follows the pointer after a press */
export interface Followed {
  /* the pointer moved: how far it is from where it was pressed; answering false stops hearing of its moves */
  move: (dx: number, dy: number, event: PointerEvent) => void | false;
  /* the pointer was let go */
  up?: (event: PointerEvent) => void;
  /* the pointer was taken away; what does not say so is not told */
  cancel?: () => void;
}
/* Follows the pointer from a press until it is let go: the holder keeps the pointer meanwhile, so the moves arrive there
   wherever the pointer is. It answers how to stop following before that. */
export function follow(event: PointerEvent, holder: HTMLElement, on: Followed): () => void {
  const startX = event.clientX;
  const startY = event.clientY;
  const move = (event: PointerEvent): void => {
    if (on.move(event.clientX - startX, event.clientY - startY, event) === false) {
      holder.removeEventListener('pointermove', move);
    }
  };
  const stop = (): void => {
    holder.removeEventListener('pointermove', move);
    holder.removeEventListener('pointerup', up);
    if (on.cancel) {
      holder.removeEventListener('pointercancel', on.cancel);
    }
  };
  const up = (event: PointerEvent): void => {
    stop();
    on.up?.(event);
  };
  holder.setPointerCapture(event.pointerId);
  holder.addEventListener('pointermove', move);
  holder.addEventListener('pointerup', up);
  if (on.cancel) {
    holder.addEventListener('pointercancel', on.cancel);
  }
  return stop;
}

/* how long after a click, in milliseconds, a click on the same thing is the second one */
const MOMENT = 450;
/* The clicks on the things of one place, to tell the second click on one of them. */
export class Clicks {
  private id: string | null = null;
  private time = 0;
  /* Whether this click is the second one on the same thing within a moment. A first click is remembered, a second one
     is forgotten, so a third is a first again; where a second click does nothing, it counts as a first. */
  second(id: string, counts = true): boolean {
    const now = Date.now();
    if (counts && this.id === id && now - this.time < MOMENT) {
      this.forget();
      return true;
    }
    this.id = id;
    this.time = now;
    return false;
  }
  /* the next click is a first one, whatever it is on */
  forget(): void {
    this.id = null;
    this.time = 0;
  }
}
