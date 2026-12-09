/* The parts of the IDE page, each drawn by an effect (etalii.adp spec 109, contracts/window-state.md): a part reads what
   it shows from the window's state and the storage while it draws, and is drawn again when something it read changed,
   once for a batch of changes, and at no other time. What a part asked the storage for and did not have yet counts as
   read: when it arrives that part is drawn, and no other.

   Until every part is registered here, repaint.ts asks for a part by its name as before: for a part of this module that
   is a nudge of its own signal, which runs its effect. */
import { batch, effect, signal, type Signal, untracked } from '@preact/signals-core';

export type Part =
  | 'explorer'
  | 'editor'
  | 'tabs'
  | 'properties'
  | 'status'
  | 'title'
  | 'problems'
  | 'commit'
  | 'git'
  | 'agent'
  | 'marks';

interface Registered {
  /* raised to draw the part again without a change it read, as repaint asks while code still names parts */
  nudge: Signal<number>;
  stop: () => void;
}
const registered = new Map<Part, Registered>();

/* raised when something the page asked the storage for arrived; read only by a part that went without it */
const arrivals = signal(0);
/* the part whose draw runs now */
let drawing: Part | null = null;

/* registers a part once, by the module that draws it; drawing it again replaces the one before */
export function part(name: Part, draw: () => void): () => void {
  registered.get(name)?.stop();
  const nudge = signal(0);
  /* registered before its first draw, which runs at once and may wait for something */
  const entry: Registered = { nudge, stop: () => undefined };
  registered.set(name, entry);
  entry.stop = effect(() => {
    void nudge.value;
    const outer = drawing;
    drawing = name;
    try {
      draw();
    } finally {
      drawing = outer;
    }
  });
  return () => {
    entry.stop();
    if (registered.get(name) === entry) registered.delete(name);
  };
}
/* whether a part is drawn by an effect of this module */
export const isPart = (name: Part): boolean => registered.has(name);
/* draws a registered part again, as repaint asks for it by its name */
export function nudge(name: Part): void {
  const raised = registered.get(name)?.nudge;
  if (raised) raised.value = untracked(() => raised.value) + 1;
}
/* said by what looks something up for the part being drawn and does not have it yet: the part is drawn again when
   anything the page asked for arrives */
export function waitsHere(): boolean {
  if (!drawing || !registered.has(drawing)) return false;
  void arrivals.value;
  return true;
}
/* something the page asked for is here: the parts that went without something are drawn again */
export function arrived(): void {
  arrivals.value = untracked(() => arrivals.value) + 1;
}
/* said by a lookup that does not have what it was asked for yet, as an item by its id: the part being drawn waits for
   it */
export function awaited(): void {
  waitsHere();
}

/* What a part reads of a store of the storage counts as read: the store's change, the page's own as well, draws the
   part again. By the store's name in the contract (Solution, Git, Content, Status, …). */
const stores = new Map<string, Signal<number>>();
const storeSignal = (name: string): Signal<number> => {
  let found = stores.get(name);
  if (!found) stores.set(name, (found = signal(0)));
  return found;
};
export function readsStore(...names: string[]): void {
  for (const name of names) void storeSignal(name).value;
}
/* the stores that changed at one time draw what read them once, together */
const changedStores = new Set<string>();
export function storeChanged(name: string): void {
  if (!changedStores.size)
    queueMicrotask(() =>
      batch(() => {
        for (const one of changedStores) {
          const changed = storeSignal(one);
          changed.value = untracked(() => changed.value) + 1;
        }
        changedStores.clear();
      }),
    );
  changedStores.add(name);
}
