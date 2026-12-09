/* The parts of the IDE page that are drawn from its state. A part that changes the state asks for the parts that show
   it to be drawn again, without knowing the modules that draw them; main.ts says which function draws which part. */

import { batch } from '@preact/signals-core';
import { arrived as arrivedHere, drawingNow, isPart, nudge, type Part, waitsHere } from './parts';

/* marks is the selected item as the document area marks it, without the open item being drawn again. A part that
   parts.ts draws is asked for by a nudge of its effect; the others as before. */
export type { Part };

const painters: Partial<Record<Part, () => void>> = {};
/* run after parts were drawn: the window's state may have changed with them */
let after: (() => void) | null = null;

export function paints(by: Record<Part, () => void>, then: () => void): void {
  Object.assign(painters, by);
  after = then;
}
export function repaint(...parts: Part[]): void {
  batch(() => {
    for (const part of parts) if (isPart(part)) nudge(part);
  });
  for (const part of parts) if (!isPart(part)) painted(part, () => painters[part]?.());
  after?.();
  if (!repaintedSoon && repainted.size) {
    repaintedSoon = true;
    queueMicrotask(() => {
      repaintedSoon = false;
      for (const listener of repainted) listener();
    });
  }
}
/* what wants to know that the page drew anything again, once for the parts drawn at one time, as a collaboration of
   a hierarchy, which sends what changed in it */
const repainted = new Set<() => void>();
let repaintedSoon = false;
export function onRepainted(listener: () => void): () => void {
  repainted.add(listener);
  return () => repainted.delete(listener);
}
/* The part that is being drawn, and the parts that drew without something they asked the storage for: an item
   somebody names, or what a search finds. Those are drawn again when it is here, and no other part is: drawing a part
   again takes away what is only in it, such as the width a page is looked at in. */
let drawing: Part | null = null;
const waits = new Set<Part>();
export function painted(part: Part, draw: () => void): void {
  const outer = drawing;
  drawing = part;
  try {
    draw();
  } finally {
    drawing = outer;
  }
}
/* said by what looks something up for a part and does not have it yet */
export function awaited(): void {
  if (waitsHere()) partsWait = true;
  else if (drawing ?? drawingNow()) waits.add((drawing ?? drawingNow())!);
}
/* a part of parts.ts went without something: it is drawn by its own effect when that arrives */
let partsWait = false;
/* everything that shows the hierarchy, the selection or the open document; the Git tool window is among them for the
   linked repositories it lists, and the Commit tool window for the files that are changed */
export function repaintAll(): void {
  repaint('explorer', 'editor', 'properties', 'status', 'git', 'commit');
}
/* What a command of git shows in. The log, the changes, the title bar and the status bar say where the repository is.
   A command can also leave a file in conflict, or take a conflict away: the Problems name such a file, the Explorer
   marks it and the document area does not let it be changed. What the storage tells of the page's own call is no change
   of somebody else, so nothing but the one who called draws these (storage/link.ts). */
export function repaintGit(): void {
  repaint('commit', 'git', 'title', 'status', 'problems', 'explorer', 'editor');
}
/* how the Properties are drawn for what arrived: not while somebody is in a field of them */
let arrived: (() => void) | null = null;
export function paintsArrived(by: () => void): void {
  arrived = by;
}
/* What the page asked for is here now: the parts that drew without it are drawn again. Nothing changed, so a field
   somebody is in stays. Where no part said that it waits, something outside a part asked, and every part is drawn. */
export function repaintArrived(): void {
  const parts: Part[] =
    waits.size || partsWait
      ? [...waits]
      : ['title', 'problems', 'commit', 'git', 'explorer', 'properties', 'status', 'editor', 'agent'];
  waits.clear();
  partsWait = false;
  arrivedHere();
  repaint(...parts.filter(part => part !== 'properties'));
  if (parts.includes('properties')) arrived?.();
}
/* every part, as after something the page asked for itself was done */
export function repaintEverything(): void {
  repaint('title', 'problems', 'commit', 'git', 'explorer', 'properties', 'status', 'editor', 'agent');
}
/* Every part, after a change the page did not make itself: another window, another person, a file that changed on
   disk. Nothing was done in the Properties, so a field somebody is in is not taken away under them: the Properties
   are drawn as for what arrived, in their place before the document area, which reads what they show. */
export function repaintForeign(): void {
  repaint('title', 'problems', 'commit', 'git', 'explorer');
  arrived?.();
  repaint('status', 'editor', 'agent');
}
