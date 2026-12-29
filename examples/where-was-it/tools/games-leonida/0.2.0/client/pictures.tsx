/* The pictures of the kinds of places and of the ways to travel, drawn as Plicea's icons are: 16 wide, in the color of
   their text. */
import type { VNode } from 'preact';
import { DRAWN } from './pictures';

/** A picture of the tool, by its name; filled where it is said so. */
export const pic = (name: string, cls = ''): VNode => (
  <svg
    class={'i ' + cls}
    viewBox="0 0 16 16"
    aria-hidden="true"
    // the drawings are the constants above, never what a person typed
    dangerouslySetInnerHTML={{ __html: DRAWN[name] ?? DRAWN.sparkle ?? '' }}
  />
);
