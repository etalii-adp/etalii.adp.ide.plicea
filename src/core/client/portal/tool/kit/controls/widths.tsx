/* The widths a page can be looked at in, as buttons beside the crumbs: a web page and an HTML document (spec 107) are
   looked at in the same three. */
import type { VNode } from 'preact';
import { Side } from '../surface.tsx';
import { WIDTHS } from './widths';
import { nth } from '../../../../../platform/present';

/* the buttons; width is the one chosen, and none before one was */
export const Widths = ({
  id,
  width,
  setWidth,
}: {
  id: string;
  width: number | null;
  setWidth: (width: number) => void;
}): VNode => (
  <Side>
    <div class="seg" id={id}>
      {WIDTHS.map(([shown, name]) => (
        <button
          class={shown === (width ?? nth(WIDTHS, 0)[0]) ? 'on' : ''}
          data-w={shown}
          onClick={() => {
            setWidth(shown);
          }}
        >
          {name}
        </button>
      ))}
    </div>
  </Side>
);
