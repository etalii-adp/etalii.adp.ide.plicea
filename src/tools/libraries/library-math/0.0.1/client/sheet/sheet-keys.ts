/* The keys of a sheet while no formula is typed in: opening what is selected, typing into it, going to the nearest card,
   nudging, and choosing a way to work. */
import type { Drawing } from './form';
import { isPlaced, partsOfKey } from './names';
import { run } from './changing';
import { begin, update } from './typing';
import { isCharacter, typingKey } from './typing-keys';
import { typed } from '../../notation/keys/typed';
import { type Card, type Sheet, cardOf, moved, readingOrder, stepOf } from '../../public';
import {
  KEYS,
  type KeyScope,
  type MenuEntry,
  SELECT,
  pressed,
  wayOfKey,
} from '../../../../../../core/client/portal/tool/kit';

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* the card nearest to one in a direction, those beside the way there counting as twice as far off it */
function nearest(sheet: Sheet, from: Card, [dx, dy]: readonly [number, number]): Card | undefined {
  let best: Card | undefined;
  let score = Infinity;
  for (const card of sheet.cards) {
    const x = card.x - from.x;
    const y = card.y - from.y;
    const along = x * dx + y * dy;
    const value = along + Math.abs(x * dy - y * dx) * 2;
    if (card !== from && along > 0 && value < score) {
      score = value;
      best = card;
    }
  }
  return best;
}

/* the step what is selected is, is in or ends with */
const stepIn = (sheet: Sheet, one: string): string | undefined =>
  partsOfKey(one)?.step ?? stepOf(sheet, one)?.step.id ?? cardOf(sheet, one)?.steps.at(-1)?.id;

/* starts typing in what is selected alone: with the keys that open and rename, and with a character, which is typed */
function typingStarted(drawing: Drawing, one: string | undefined, event: KeyboardEvent): boolean {
  const step = one && drawing.writable ? stepIn(drawing.sheet, one) : undefined;
  if (!step) {
    return false;
  }
  if (pressed(event, KEYS.open) || pressed(event, KEYS.rename)) {
    begin(drawing, step);
    return true;
  }
  if (!isCharacter(event) || event.key === ' ') {
    return false;
  }
  begin(drawing, step);
  const now = drawing.typingNow.current;
  if (now) {
    update(drawing, typed(now.state, event.key, drawing.form.commands()).state);
  }
  return true;
}

/* selects the card nearest to what is selected in a direction, or the first where nothing is */
function goNearest({ sheet, shown }: Drawing, one: string | undefined, way: readonly [number, number]): void {
  const from = one ? (cardOf(sheet, one) ?? stepOf(sheet, one)?.card) : undefined;
  const to = from ? nearest(sheet, from, way) : readingOrder(sheet)[0];
  if (to) {
    shown.pick(to.id);
  }
}

/* moves the cards and frames selected a little; answers whether any is */
function nudged(drawing: Drawing, [dx, dy]: readonly [number, number], by: number): boolean {
  const { selecting, sheet } = drawing;
  const ids = selecting.ids.filter(id => isPlaced(sheet, id));
  if (ids.length) {
    void run(drawing, now => moved(now, ids, dx * by, dy * by));
  }
  return selecting.ids.length > 0;
}

/* an arrow with Alt goes to the nearest card, and with Ctrl nudges what is selected */
function arrowTook(drawing: Drawing, one: string | undefined, event: KeyboardEvent): boolean {
  const way = ARROWS[event.key];
  if (!way) {
    return false;
  }
  if (event.altKey) {
    goNearest(drawing, one, way);
    return true;
  }
  return (event.ctrlKey || event.metaKey) && !drawing.shown.locked && nudged(drawing, way, event.shiftKey ? 1 : 8);
}

/* the keys of the ways to work, and Escape, which goes back to Select */
function wayTook({ chosen, form, shown }: Drawing, event: KeyboardEvent): boolean {
  const to = shown.locked ? undefined : wayOfKey(event, [...form.ways, ...shown.groups]);
  const back = event.key === 'Escape' && chosen !== SELECT ? SELECT : undefined;
  if (to ?? back) {
    shown.choose?.(to ?? SELECT);
    return true;
  }
  return false;
}

/** The keys of a sheet, with what its menu offers for what is selected. */
export const keysOf = (drawing: Drawing, actions: (ids: readonly string[]) => MenuEntry[]): KeyScope => ({
  commands: () => {
    const { ids } = drawing.selecting;
    return ids.length && !drawing.typingNow.current ? actions(ids) : [];
  },
  keys: event => {
    const now = drawing.typingNow.current;
    if (now) {
      return typingKey(drawing, now, event);
    }
    const { ids } = drawing.selecting;
    const one = ids.length === 1 ? ids[0] : undefined;
    return (
      typingStarted(drawing, one, event) ||
      arrowTook(drawing, one, event) ||
      wayTook(drawing, event) ||
      drawing.selecting.key(event)
    );
  },
});
