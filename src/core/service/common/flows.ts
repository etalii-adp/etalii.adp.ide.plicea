/* What an arrow between two children of a level can be, the same for every backend: from one child to another, one
   arrow for each pair, and what a change to one is called. */
import { Refused } from '../../storage/backend';
import { present } from '../../platform/present';

export type Pair = readonly [from: string, to: string];
/* what is asked: the arrow that was, where one was, and the one it is from now on, where it stays */
export interface FlowChange {
  fromWas: string;
  toWas: string;
  fromId: string;
  toId: string;
}

/* The arrows of a level after a change, and what the change is called; children are the ids of the level's children,
   and name says what one of them is called. Nothing changes where the arrow is as it was. */
export function flowsAfter(
  flows: readonly Pair[],
  children: readonly string[],
  change: FlowChange,
  name: (id: string) => string,
): { flows: Pair[]; label: string; message: string } | null {
  const was: Pair | null = change.fromWas || change.toWas ? [change.fromWas, change.toWas] : null;
  const now: Pair | null = change.fromId || change.toId ? [change.fromId, change.toId] : null;
  const at = (pair: Pair): number => flows.findIndex(flow => flow[0] === pair[0] && flow[1] === pair[1]);
  if (!was && !now) {
    throw new Refused('invalid', 'An arrow has a start and an end.');
  }
  if (was && at(was) < 0) {
    throw new Refused('gone', 'That arrow is no longer there.');
  }
  if (now) {
    for (const id of now) {
      if (!children.includes(id)) {
        throw new Refused('invalid', 'An arrow leads from an item of the canvas to another.');
      }
    }
    if (now[0] === now[1]) {
      throw new Refused('invalid', 'An arrow leads to another item than it starts at.');
    }
    if (was && was[0] === now[0] && was[1] === now[1]) {
      return null;
    }
    if (at(now) >= 0) {
      throw new Refused('invalid', `There is an arrow from ${name(now[0])} to ${name(now[1])} already.`);
    }
  }
  const of = (pair: Pair): string => `from ${name(pair[0])} to ${name(pair[1])}`;
  if (!was) {
    return { flows: [...flows, present(now, 'now')], label: `Add an arrow ${of(present(now, 'now'))}`, message: '' };
  }
  const kept = flows.filter((_, i) => i !== at(was));
  if (!now) {
    return { flows: kept, label: `Delete the arrow ${of(was)}`, message: 'Arrow deleted' };
  }
  const changed = [...flows];
  changed[at(was)] = now;
  return { flows: changed, label: `Change the arrow ${of(was)}`, message: '' };
}
