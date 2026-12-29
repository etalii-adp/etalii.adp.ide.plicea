/* The passages of an SDG evaluation, and the targets they touch, as Link lists them (src/core/platform/service/items.ts):
   a passage by its id, and a target by its number until it is linked, when it takes the id of what it is linked with
   (linkedTargets). A passage that was updated elsewhere takes its id and its name here too; the name of a target is that
   of the 2030 Agenda and stays. */
import {
  type ItemsForm,
  type ItemUpdate,
  type LinkableItem,
  placedKey,
  placeOfKey,
} from '../../../../../../core/platform/service/items';
import type { SdgDocument } from '../../document';
import { ID } from '../../disk/values';
import { placeOfTarget, targetOf, targetSaid } from '../../format/goals';
import { agent } from '../agent/agent';

type Doc = SdgDocument;

/* the targets that can be linked: those a passage touches, and those that are linked already */
function targetsOf(doc: Doc): LinkableItem[] {
  const ids = new Map(doc.linkedTargets.map(one => [one.target, one.id]));
  const numbers = new Set([...doc.verdicts.map(one => one.target), ...ids.keys()]);
  return [...numbers]
    .filter(number => targetOf(number))
    .sort((a, b) => placeOfTarget(a) - placeOfTarget(b))
    .map(number => {
      const id = ids.get(number);
      return {
        key: id ?? placedKey(number),
        ...(id === undefined ? {} : { id }),
        name: targetSaid(number),
        path: ['Targets'],
        what: 'Target',
      };
    });
}

function updated(doc: Doc, { key, newId, name }: ItemUpdate): boolean {
  const passage = doc.passages.find(one => one.id === key);
  if (passage) {
    if (newId) {
      for (const verdict of doc.verdicts) {
        verdict.passage = verdict.passage === key ? newId : verdict.passage;
      }
      passage.id = newId;
    }
    passage.name = name ?? passage.name;
    return true;
  }
  const number = placeOfKey(key);
  const linked = doc.linkedTargets.find(one => one.id === key || one.target === number);
  if (linked) {
    linked.id = newId ?? linked.id;
    return true;
  }
  if (number === undefined || !targetOf(number)) {
    return false;
  }
  if (newId) {
    doc.linkedTargets.push({ target: number, id: newId });
  }
  return true;
}

export const items: ItemsForm<Doc> = {
  read: agent.read,
  write: agent.write,
  items: doc => [
    ...doc.passages.map(one => ({ key: one.id, id: one.id, name: one.name, path: ['Passages'], what: 'Passage' })),
    ...targetsOf(doc),
  ],
  update: (doc: Doc, update: ItemUpdate) => {
    const copy = structuredClone(doc);
    return updated(copy, update) ? copy : undefined;
  },
  accepts: id => ID.test(id),
};
