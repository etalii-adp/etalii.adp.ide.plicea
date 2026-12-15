/* What a page, a section or a setting of the Settings dialog is about, said where it is asked for rather than always: an
   info icon that shows the text as a tooltip while the pointer rests on it or while it has the keyboard's focus, and
   hides it again when the pointer leaves, the focus moves on or Escape is pressed. The tooltip is placed on the page
   itself (fixed), beside the icon, so that no part of the dialog that scrolls cuts it off. Its style is settings.css. */
import type { VNode } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import { ico } from '../symbols';

/* how far from the icon and from the edges of the window the tooltip is kept, and how wide it is at most */
const GAP = 6;
const EDGE = 8;
const WIDTH = 420;

interface Place {
  left: number;
  top: number;
  above: boolean;
}

/* where the tooltip goes for an icon: below it, or above it where the window has more room there */
function placeOf(icon: DOMRect): Place {
  const width = Math.min(WIDTH, window.innerWidth - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(icon.left, window.innerWidth - width - EDGE));
  const above = icon.bottom > window.innerHeight * 0.6;
  return { left, top: above ? window.innerHeight - icon.top + GAP : icon.bottom + GAP, above };
}

/* warn draws a warning sign in place of the info icon, for what cannot be done rather than what something is for */
export const InfoTip = ({ text, label, warn = false }: { text: string; label: string; warn?: boolean }): VNode => {
  const id = useId();
  const icon = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<Place | undefined>(undefined);
  const show = (): void => {
    const at = icon.current?.getBoundingClientRect();
    if (at) setPlace(placeOf(at));
  };
  const hide = (): void => setPlace(undefined);
  return (
    <span class="st-info-at">
      <button
        type="button"
        class={'st-info' + (warn ? ' st-warn' : '')}
        ref={icon}
        aria-label={warn ? `Why settings of ${label} cannot be set here` : `About ${label}`}
        data-warn={warn ? '' : undefined}
        aria-describedby={id}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={event => {
          /* Escape hides the tooltip, and closes the dialog only where no tooltip shows */
          if (event.key !== 'Escape' || !place) return;
          event.preventDefault();
          event.stopPropagation();
          hide();
        }}
      >
        {ico(warn ? 'warning' : 'info')}
      </button>
      <span
        class={'st-tip' + (place?.above ? ' above' : '')}
        id={id}
        role="tooltip"
        hidden={!place}
        style={
          place ? (place.above ? { left: place.left, bottom: place.top } : { left: place.left, top: place.top }) : {}
        }
      >
        {text}
      </span>
    </span>
  );
};
