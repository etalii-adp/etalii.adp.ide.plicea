/* The variables and loops of a causal loop diagram as Link lists them (src/core/platform/service/items.ts): each by its id,
   or, where it has none yet, by its place (v.0 for the first variable, o.0 for the first loop); and one that was linked
   and updated elsewhere takes its id and its name here too, with every place its id is named: the members of the
   loops and what the scenarios say of it. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type ItemUpdate,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import type { CausalLoopDocument } from '../../document';
import { agent } from '../agent/agent';

type Doc = CausalLoopDocument;
/* what an id of a variable or a loop may be, as the diagram's collaboration reads it */
const ID = /^[A-Za-z0-9_-]{1,31}$/;

/* the key of a variable (v) or a loop (o): its id, or its place where it has none */
export const keyOfVariable = (variable: { id?: string }, at: number): string => variable.id ?? placedKey(`v.${at}`);
export const keyOfLoop = (loop: { id?: string }, at: number): string => loop.id ?? placedKey(`o.${at}`);

/* every place a diagram names the id of a variable, given another */
function variableRenamed(doc: Doc, from: string, to: string): void {
  const swap = (id: string): string => (id === from ? to : id);
  for (const loop of doc.loops) {
    if (loop.members) {
      loop.members = loop.members.map(swap);
    }
  }
  for (const scenario of doc.scenarios ?? []) {
    for (const value of scenario.values ?? []) {
      value.variable = swap(value.variable);
    }
    for (const variable of scenario.variables ?? []) {
      variable.id = swap(variable.id);
    }
    for (const link of scenario.links ?? []) {
      link.from = swap(link.from);
      link.to = swap(link.to);
    }
    for (const loop of scenario.loops ?? []) {
      if (loop.members) {
        loop.members = loop.members.map(swap);
      }
    }
  }
}
/* every place a diagram names the id of a loop, given another */
function loopRenamed(doc: Doc, from: string, to: string): void {
  for (const scenario of doc.scenarios ?? []) {
    for (const loop of scenario.loops ?? []) {
      if (loop.id === from) {
        loop.id = to;
      }
    }
  }
}

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc => [
    ...doc.variables.map((variable, at): LinkableItem => ({
      key: keyOfVariable(variable, at),
      ...(variable.id ? { id: variable.id } : {}),
      name: variable.name,
      path: [],
      what: 'Variable',
    })),
    ...doc.loops.map((loop, at): LinkableItem => ({
      key: keyOfLoop(loop, at),
      ...(loop.id ? { id: loop.id } : {}),
      name: loop.name,
      path: [],
      what: 'Loop',
    })),
  ],
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    const place = placeOfKey(update.key);
    const at = (list: ReadonlyArray<{ id?: string }>, sort: string): number =>
      place
        ? place.startsWith(`${sort}.`) && !list[Number(place.slice(2))]?.id
          ? Number(place.slice(2))
          : -1
        : list.findIndex(one => one.id === update.key);
    const variable = at(copy.variables, 'v');
    const loop = variable < 0 ? at(copy.loops, 'o') : -1;
    const found = variable >= 0 ? copy.variables[variable] : loop >= 0 ? copy.loops[loop] : undefined;
    if (!found) {
      return undefined;
    }
    if (update.newId) {
      if (found.id && variable >= 0) {
        variableRenamed(copy, found.id, update.newId);
      }
      if (found.id && loop >= 0) {
        loopRenamed(copy, found.id, update.newId);
      }
      found.id = update.newId;
    }
    if (update.name !== undefined) {
      found.name = update.name;
    }
    return copy;
  },
  accepts: id => ID.test(id),
};
