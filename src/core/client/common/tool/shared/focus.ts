/* What an element that takes the focus without being a field, a button or a link is to a screen reader, and the keys
   that press it. Such an element says what it is by one of these roles and what it holds by its aria-label. */
import type { TargetedKeyboardEvent } from 'preact';

/* a surface that is worked on with the keys and the pointer of its own, as the canvas or a map: the keys go to it and
   not to the screen reader */
export const SURFACE = 'application';
/* an area that scrolls, which takes the focus so that the keys scroll it */
export const REGION = 'region';
/* the edge between two parts that is moved with the arrow keys: a separator that takes the focus says where it is */
export const SPLITTER = 'separator';

/* Enter and Space press an element that is drawn as a button and is none, as they press a button. A key in an element
   within it is that element's. */
export const pressKeys =
  (press: (from: HTMLElement) => void) =>
  (event: TargetedKeyboardEvent<HTMLElement>): void => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    press(event.currentTarget);
  };
