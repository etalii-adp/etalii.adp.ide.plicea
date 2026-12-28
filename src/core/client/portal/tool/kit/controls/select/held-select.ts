/* What is chosen on a canvas while a key or the pointer is held, and the box a band draws. */
import type { DeepReadonly, Point, ToolboxEntry, ToolboxGroup } from '../../../../../contract/types';
import { useEffect, useRef, useState } from 'preact/hooks';
import { present } from '../../../../../../platform/present';

/* the way in which what is clicked is selected and what is dragged is moved */
export const SELECT = 'select';

/* the way in which an arrow is drawn from one thing to another */
export const RELATION = 'relation';

/* Select and Relation as the Toolbox shows them; hint says how each is worked with on the canvas it is offered for */
export const selectEntry = (hint: string, key = 'V'): ToolboxEntry => ({
  id: SELECT,
  label: 'Select',
  icon: 'cursor',
  colour: 'muted',
  key,
  hint,
});

export const relationEntry = (hint: string, key = 'R'): ToolboxEntry => ({
  id: RELATION,
  label: 'Relation',
  icon: 'relation',
  colour: 'blue',
  key,
  hint,
});

/* the ways of a canvas whose arrows are drawn by hand: Select and Relation, in one group */
export const relationWays = (select: string, relation: string): readonly ToolboxGroup[] => [
  { title: 'Tools', entries: [selectEntry(select), relationEntry(relation)] },
];

/* the way a key chooses, of the ways that have one; none for a key with Ctrl, Alt or the Command key held */
export function wayOfKey(event: KeyboardEvent, groups: readonly ToolboxGroup[]): string | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) {
    return undefined;
  }
  const pressed = event.key.toLowerCase();
  return groups.flatMap(group => group.entries).find(entry => entry.key?.toLowerCase() === pressed)?.id;
}

/* what is selected as the one text it is kept in, and back */
const SEPARATES = ' ';

export const idsOf = (picked: string): string[] => (picked ? picked.split(SEPARATES).filter(Boolean) : []);

export const pickedOf = (ids: readonly string[]): string => ids.join(SEPARATES);

/* what is selected with one more, or with that one taken out where it was selected */
export const toggled = (ids: readonly string[], id: string): string[] =>
  ids.includes(id) ? ids.filter(one => one !== id) : [...ids, id];

/* what is selected with more beside it, each once */
export const joined = (ids: readonly string[], more: readonly string[]): string[] => [
  ...ids,
  ...more.filter(id => !ids.includes(id)),
];

/* The places of the selected elements of one list, from the last to the first, so that taking each away in turn
   leaves the places of the others what they named: those named by a prefix ("t." for "t.3"), or plainly by a number. */
export const placesOf = (elements: readonly string[], prefix = ''): number[] =>
  elements
    .filter(element => element.startsWith(prefix) && /^\d+$/.test(element.slice(prefix.length)))
    .map(element => Number(element.slice(prefix.length)))
    .sort((a, b) => b - a);

/* a box on the page or on a plane */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/* whether two boxes have anything in common, an edge included */
export const touches = (a: Box, b: Box): boolean =>
  a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;

/* the box between two points */
export const boxBetween = (a: Point, b: Point): Box => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

/* Space is held, outside a field: a drag moves the surface and draws no frame */
let space = false;

export const spaceHeld = (): boolean => space;

/* what a canvas says of itself to the Shift that chooses Select: the way that is chosen, whether nothing can be
   changed, whether text is typed or a gesture is going on, and how another way is chosen */
export interface HeldState {
  way: string;
  locked: boolean;
  busy: boolean;
  choose: (way: string) => void;
}

/* Shift held while the pointer is over a canvas chooses Select for as long as it is held, and letting it go chooses the
   way that was chosen before again; a way chosen in the Toolbox meanwhile stays chosen, and so does Select once
   something was selected while Shift was held, so that what was selected stays selected. A gesture that is going on
   when Shift is let go ends first (ended). The canvas says where the pointer is (over) and when it selects (picked). */
export class HeldSelect {
  private pointed = false;
  private shifted: { back: string; going: boolean; picked: boolean } | null = null;
  private readonly now: () => HeldState;

  constructor(now: () => HeldState) {
    this.now = now;
  }
  /* hears the keys from here on; answers how to stop */
  attach(): () => void {
    const down = (event: KeyboardEvent): void => {
      const { way, locked, busy, choose } = this.now();
      if (event.key !== 'Shift' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (!this.pointed || locked || busy || way === SELECT || this.shifted) {
        return;
      }
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) {
        return;
      }
      this.shifted = { back: way, going: true, picked: false };
      choose(SELECT);
    };
    const up = (event: KeyboardEvent): void => {
      if (event.key !== 'Shift' || !this.shifted) {
        return;
      }
      this.shifted.going = false;
      this.unshift();
    };
    const away = (): void => {
      if (this.shifted) {
        this.shifted.going = false;
      }
      this.unshift();
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', away);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', away);
    };
  }
  /* the pointer came over the canvas, or left it */
  over(inside: boolean): void {
    this.pointed = inside;
  }
  /* something is selected from here on, or nothing */
  picked(some: boolean): void {
    if (this.shifted) {
      this.shifted.picked = some;
    }
  }
  /* a gesture ended: where Shift was let go meanwhile, the way that was chosen before comes back */
  ended(): void {
    if (this.shifted && !this.shifted.going) {
      queueMicrotask(() => {
        this.unshift();
      });
    }
  }
  private unshift(): void {
    const was = this.shifted;
    const { way, busy, choose } = this.now();
    if (!was || busy) {
      return;
    }
    this.shifted = null;
    if (way === SELECT && !was.picked) {
      choose(was.back);
    }
  }
}

/* the Shift that chooses Select, for a canvas drawn with hooks; now is asked whenever a key is pressed */
export function useHeldSelect(now: () => HeldState): HeldSelect {
  const latest = useRef(now);
  latest.current = now;
  const held = useRef<HeldSelect | null>(null);
  held.current ??= new HeldSelect(() => latest.current());
  useEffect(() => present(held.current, 'held.current').attach(), []);
  return held.current;
}

/* The document as a canvas draws it while what is selected is dragged: the document with what is dragged where the
   pointer has it, so that what hangs on it (an arrow, a line, a label) follows at once, and the document itself once
   the drag ended or the document changed meanwhile. A canvas draws what this answers first, and hands the second to
   selectingOf as live. */
export interface Live<T> {
  doc: DeepReadonly<T> | null;
  show: (doc: T | null) => void;
}

/* The document a canvas draws, with a draft that shows a change while a gesture is still going, until the document
   itself changes. */
export function useLive<T>(doc: DeepReadonly<T> | null): [DeepReadonly<T> | null, Live<T>] {
  const [draft, show] = useState<{ of: DeepReadonly<T> | null; doc: T } | null>(null);
  const drawn = draft?.of === doc ? (draft.doc as DeepReadonly<T>) : doc;
  return [
    drawn,
    {
      doc,
      show: to => {
        show(to ? { of: doc, doc: to } : null);
      },
    },
  ];
}

/* How something that is selected moves with a drag: as far as within lets it go on the plane while it is dragged, and
   what letting it go there changes of the document, by how far the pointer went. */
export interface Mover<T> {
  within?: (dx: number, dy: number) => [dx: number, dy: number];
  by: (doc: T, dx: number, dy: number) => void;
}

const isTyped = (event: Event): boolean =>
  event.target instanceof HTMLElement && !!event.target.closest('input, textarea, select, [contenteditable]');
const spaceDown = (event: KeyboardEvent): void => {
  if (event.key === ' ' && !isTyped(event)) {
    space = true;
  }
};
const spaceUp = (event: KeyboardEvent): void => {
  if (event.key === ' ') {
    space = false;
  }
};
const spaceGone = (): void => {
  space = false;
};
/* Follows whether Space is held, wherever it is not typed into a field; the window with the canvases asks for it as it
   starts (startShell in portal/ide/window/shell.ts). */
export function followSpace(): void {
  window.addEventListener('keydown', spaceDown);
  window.addEventListener('keyup', spaceUp);
  window.addEventListener('blur', spaceGone);
}
