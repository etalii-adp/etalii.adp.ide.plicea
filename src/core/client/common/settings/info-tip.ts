/* What the template info-tip.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* how far from the icon and from the edges of the window the tooltip is kept, and how wide it is at most */
import type { RefObject } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';

const GAP = 6;

const EDGE = 8;

const WIDTH = 420;

export interface Place {
  left: number;
  top: number;
  above: boolean;
}

/* where the tooltip goes for an icon: below it, or above it where the window has more room there */
export function placeOf(icon: DOMRect): Place {
  const width = Math.min(WIDTH, window.innerWidth - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(icon.left, window.innerWidth - width - EDGE));
  const above = icon.bottom > window.innerHeight * 0.6;
  return { left, top: above ? window.innerHeight - icon.top + GAP : icon.bottom + GAP, above };
}

/* where the tooltip is drawn, in pixels: Preact 11 sets a style's number as it is, and a length without its unit is
   no length, so a bare number would leave the tooltip where the page put it rather than beside its icon */
export function styleOf(place: Place | undefined): { left?: string; top?: string; bottom?: string } {
  if (!place) {
    return {};
  }
  return place.above
    ? { left: `${place.left}px`, bottom: `${place.top}px` }
    : { left: `${place.left}px`, top: `${place.top}px` };
}

/* what InfoTip shows and what its events do, worked out before it is drawn */
export function useInfoTip({
  text,
  label,
  warn = false,
  why = false,
  tag,
}: {
  text: string;
  label: string;
  warn?: boolean;
  why?: boolean;
  tag?: string;
}): {
  id: string;
  icon: RefObject<HTMLButtonElement | null>;
  place: Place | undefined;
  show: () => void;
  hide: () => void;
  text: string;
  warn: boolean;
  tag: string | undefined;
  named: string;
} {
  const id = useId();
  const icon = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<Place | undefined>(undefined);
  const show = (): void => {
    const at = icon.current?.getBoundingClientRect();
    if (at) {
      setPlace(placeOf(at));
    }
  };
  const hide = (): void => {
    setPlace(undefined);
  };
  /* what the icon is called for a screen reader */
  const named = warn
    ? `Why settings of ${label} cannot be set here`
    : why
      ? `Why ${label} cannot be changed`
      : tag
        ? `${label}: ${tag}`
        : `About ${label}`;
  return { id, icon, place, show, hide, text, warn, tag, named };
}
