/* What window.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* what a field says where the things it is of do not have the same */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Choice } from '../../../../../core/client/common/tool/kit';
import type { PropField, PropSlider, PropStepper } from '../../../../../core/client/common/tool/kit';
import { useState, useRef, useEffect } from 'preact/hooks';

export const DIFFERS = 'Differs';

/* the most options a searched list shows at once: the rest are found by typing more */
export const SHOWN = 100;

/* A list of options that is searched (seek): a button that says what is chosen, which opens on a box that finds options
   by what they are called, any word in any order, and the list of those found under it. Up and Down go through what is
   found, Enter chooses it, Escape and leaving it close it without a change. */
/* An option of a long list may say where it belongs, as "Military Combatant / Surface Combatant / Battleship (CLBB--)":
   it is shown by its last part, with the parts before it smaller under it, and found by all of them. */
const PATH = ' / ';

export const leafOf = (name: string): string =>
  name.includes(PATH) ? name.slice(name.lastIndexOf(PATH) + PATH.length) : name;

export const pathOf = (name: string): string => (name.includes(PATH) ? name.slice(0, name.lastIndexOf(PATH)) : '');

/* the most room a searched list takes: its box and the list under it */
const POP_ROOM = 320;

/* where a searched list stands: under its button, or over it where there is no room under it, as wide as the button
   but never less than the list's least width */
export const popAt = (button: Element | null): string => {
  if (!button) {
    return '';
  }
  const r = button.getBoundingClientRect();
  const width = Math.max(r.width, 220);
  const left = Math.max(4, Math.min(r.left, innerWidth - width - 4));
  const below = innerHeight - r.bottom;
  const up = below < POP_ROOM && r.top > below;
  return `left:${left}px;width:${width}px;max-height:${Math.max(120, (up ? r.top : below) - 8)}px;${
    up ? `bottom:${innerHeight - r.top + 2}px` : `top:${r.bottom + 2}px`
  }`;
};

/* what Seek is drawn with (useSeek) */
export interface DrawnSeek {
  open: boolean;
  setOpen: Dispatch<StateUpdater<boolean>>;
  typed: string;
  type: Dispatch<StateUpdater<string>>;
  at: number;
  go: Dispatch<StateUpdater<number>>;
  where: string;
  place: Dispatch<StateUpdater<string>>;
  box: RefObject<HTMLSpanElement | null>;
  options: readonly Choice[];
  chosen: Choice | undefined;
  found: readonly Choice[];
  shown: Choice[];
  choose: (value: string) => void;
  control: PropField;
  label: string;
}

/* what Seek shows and what its events do, worked out before it is drawn */
export function useSeek({ control, label }: { control: PropField; label: string }): DrawnSeek {
  const [open, setOpen] = useState(false);
  const [typed, type] = useState('');
  const [at, go] = useState(0);
  /* where the list stands on the page: it is fixed there, over every panel, rather than inside the Properties, which
     would cut it off (and scroll to show it) where it reaches past their bottom */
  const [where, place] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  const options = control.options ?? [];
  const chosen = options.find(([value]) => value === control.field);
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length
    ? options.filter(([, name]) => words.every(word => name.toLowerCase().includes(word)))
    : options;
  const shown = found.slice(0, SHOWN);
  useEffect(() => {
    if (!open) {
      return;
    }
    const away = (event: PointerEvent): void => {
      if (!box.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    /* the list is fixed on the page, so it follows its field when a box that holds the field is scrolled (as the
       Properties, also by the browser when the field is focused), and closes once the field is out of sight; a scroll
       of anything else, as a table beside the Properties, leaves it where it is */
    const moved = (event: Event): void => {
      const scrolled = event.target instanceof Document ? event.target.documentElement : event.target;
      const field = box.current;
      if (!(scrolled instanceof Node) || !field || scrolled === field || !scrolled.contains(field)) {
        return;
      }
      const r = field.getBoundingClientRect();
      const seen = scrolled instanceof Element ? scrolled.getBoundingClientRect() : null;
      const out =
        r.height === 0 ||
        r.bottom < 0 ||
        r.top > innerHeight ||
        (!!seen && (r.bottom < seen.top || r.top > seen.bottom));
      if (out) {
        setOpen(false);
      } else {
        place(popAt(field));
      }
    };
    const shut = (): void => {
      setOpen(false);
    };
    addEventListener('pointerdown', away, true);
    addEventListener('scroll', moved, true);
    addEventListener('resize', shut);
    return () => {
      removeEventListener('pointerdown', away, true);
      removeEventListener('scroll', moved, true);
      removeEventListener('resize', shut);
    };
  }, [open]);
  const choose = (value: string): void => {
    setOpen(false);
    if (value !== control.field) {
      control.set(value);
    }
  };
  return {
    open,
    setOpen,
    typed,
    type,
    at,
    go,
    where,
    place,
    box,
    options,
    chosen,
    found,
    shown,
    choose,
    control,
    label,
  };
}

/* what Slider shows and what its events do, worked out before it is drawn */
export function useSlider({ control, label }: { control: PropSlider; label: string }): {
  hold: Dispatch<StateUpdater<number | null>>;
  shown: number;
  said: string;
  control: PropSlider;
  label: string;
} {
  const [held, hold] = useState<number | null>(null);
  const shown = held ?? control.slider.value;
  const said =
    control.slider.unset && held === null
      ? 'Not set'
      : (control.slider.step < 1 ? shown.toFixed(2) : String(shown)) + (control.slider.unit ?? '');
  return { hold, shown, said, control, label };
}

/* what Stepper shows and what its events do, worked out before it is drawn */
export function useStepper({ control, label }: { control: PropStepper; label: string }): {
  at: number;
  go: (by: number) => void;
  control: PropStepper;
  label: string;
} {
  const at = control.among.indexOf(control.stepper);
  const go = (by: number): void => {
    const to =
      at < 0 ? (by > 0 ? 0 : control.among.length - 1) : Math.min(control.among.length - 1, Math.max(0, at + by));
    if (to !== at && control.among[to] !== undefined) {
      control.set(control.among[to]);
    }
  };
  return { at, go, control, label };
}
