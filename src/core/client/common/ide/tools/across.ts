/* What the template across.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* what a line of text is in: an element of the class tx, whose text is in a span of its own that is moved across */
const LINES = '.tx > .ac';

/* how far the texts of a group are moved across, kept on the element they are all in as --across */
export function moveTo(room: HTMLElement, group: string, left: number, from?: HTMLElement): void {
  room.style.setProperty('--across', `${left}px`);
  for (const bar of room.querySelectorAll<HTMLElement>(`.ac-bar[data-across="${group}"]`))
    if (bar !== from && bar.scrollLeft !== left) bar.scrollLeft = left;
}

/* the widest a line of the group is past the side it is shown in, in pixels: 0 where every line fits */
export function overflowOf(room: HTMLElement): number {
  let most = 0;
  for (const text of room.querySelectorAll<HTMLElement>(LINES)) {
    const side = text.parentElement as HTMLElement;
    const style = getComputedStyle(side);
    const space = side.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    most = Math.max(most, text.offsetWidth - space);
  }
  return Math.max(0, Math.ceil(most));
}

/* Moves the texts of the room by the wheel, where it turns sideways or with Shift: the scrollbars follow. */
export function wheel(event: WheelEvent, room: HTMLElement, group: string): void {
  const by = event.deltaX || (event.shiftKey ? event.deltaY : 0);
  const bar = room.querySelector<HTMLElement>(`.ac-bar[data-across="${group}"]`);
  if (!by || !bar || bar.scrollWidth <= bar.clientWidth) return;
  event.preventDefault();
  const left = Math.max(0, Math.min(bar.scrollWidth - bar.clientWidth, bar.scrollLeft + by));
  moveTo(room, group, left);
}
