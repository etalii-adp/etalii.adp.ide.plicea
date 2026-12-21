/* The cards and steps of a sheet of mathematics as Link and search list them (src/core/platform/service/items.ts;
   etalii.adp spec 121, FR-048): a card by its id, named by its label or the linear text of its first step, and each of
   its steps under it, named by its linear text. A card renamed elsewhere takes the new name as its label; a card or a
   step given another id takes it here too, with the branches that name the step by it. An id of the sheet starts with a
   letter and holds letters, digits, _ and -. Nothing here reads a disk. */
import type { ItemsForm, LinkableItem } from '../../../../../../core/platform/service/items';
import { labelsOf, linearOf, type Sheet } from '../../../../../libraries/library-math/0.0.1/public';
import { ID, readMml } from '../../format/read';
import { written } from '../../format/write';

const shortened = (text: string): string => (text.length > 60 ? text.slice(0, 59) + '…' : text);

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items(text) {
    const read = readMml(text);
    if (read.form === 'fault') {
      return [];
    }
    const labels = labelsOf(read.sheet);
    const found: LinkableItem[] = [];
    for (const card of read.sheet.cards) {
      const first = card.steps[0] ? linearOf(card.steps[0].formula) : '';
      const name = labels.get(card.id) ?? (shortened(first) || card.id);
      found.push({ key: card.id, ...(ID.test(card.id) ? { id: card.id } : {}), name, path: [], what: 'Card' });
      for (const step of card.steps) {
        found.push({
          key: step.id,
          ...(ID.test(step.id) ? { id: step.id } : {}),
          name: shortened(linearOf(step.formula)) || step.id,
          path: [name],
          what: 'Step',
        });
      }
    }
    for (const frame of read.sheet.frames) {
      found.push({
        key: frame.id,
        ...(ID.test(frame.id) ? { id: frame.id } : {}),
        name: frame.title || frame.id,
        path: [],
        what: 'Frame',
      });
    }
    return found;
  },
  update(text, update) {
    const read = readMml(text);
    if (read.form === 'fault') {
      return undefined;
    }
    const sheet = read.sheet;
    const card = sheet.cards.find(one => one.id === update.key);
    const step = sheet.cards.flatMap(one => one.steps).find(one => one.id === update.key);
    const frame = sheet.frames.find(one => one.id === update.key);
    if (!card && !step && !frame) {
      return undefined;
    }
    const newId = update.newId;
    let next: Sheet = sheet;
    if (card) {
      next = {
        ...next,
        cards: next.cards.map(one =>
          one.id !== card.id
            ? one
            : {
                ...one,
                ...(newId ? { id: newId } : {}),
                ...(update.name !== undefined && update.name ? { label: update.name } : {}),
              },
        ),
      };
    }
    if (step && newId) {
      next = {
        ...next,
        cards: next.cards.map(one => ({
          ...one,
          ...(one.from === step.id ? { from: newId } : {}),
          steps: one.steps.map(line => (line.id === step.id ? { ...line, id: newId } : line)),
        })),
      };
    }
    if (frame) {
      next = {
        cards: next.cards.map(one => (newId && one.frame === frame.id ? { ...one, frame: newId } : one)),
        frames: next.frames.map(one =>
          one.id !== frame.id
            ? one
            : { ...one, ...(newId ? { id: newId } : {}), ...(update.name ? { title: update.name } : {}) },
        ),
      };
    }
    /* a row whose id changed is written as a new one: its old row goes, and the new one is added at the end */
    return written(read, next);
  },
  accepts: id => ID.test(id),
};
