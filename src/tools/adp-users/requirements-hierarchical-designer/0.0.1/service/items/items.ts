/* The entries of a requirement document as Link lists them (src/core/platform/service/items.ts): every item and
   requirement that has a number, with the items it is in as its path. An entry is known in its file by its number,
   which is never changed, so the id it shares with items of other documents is kept beside it, on the file's line of
   links (format/body.ts): until it is linked it is offered by its number as a place, and one that was linked and
   renamed elsewhere takes the name here too. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import { readBody } from '../../format/read-body';
import { withLink } from '../../format/with-link';
import type { Body, Entry } from '../../format/body';
import { textNow } from '../../format/former';
import { apply } from '../../format/operations';

/* what an id of a linked entry may be: what the line of links holds */
const ID = /^[0-9a-z]{1,40}$/;

const numbered = (body: Body): Entry[] => body.entries.filter(entry => entry.id === entry.number);
const pathOf = (entry: Entry): string[] => (entry.parent ? [...pathOf(entry.parent), entry.parent.title] : []);

export const items: ItemsForm<string> = {
  read: text => textNow(text),
  write: text => text,
  items: text => {
    const body = readBody(text);
    return numbered(body).map((entry): LinkableItem => {
      const id = body.links.get(entry.number);
      return {
        key: id ?? placedKey(entry.number),
        ...(id ? { id } : {}),
        name: entry.title,
        path: pathOf(entry),
        what: entry.item ? 'Item' : 'Requirement',
      };
    });
  },
  update: (text, update) => {
    const body = readBody(text);
    if (body.readOnly) {
      return undefined;
    }
    const place = placeOfKey(update.key);
    const entry = numbered(body).find(one =>
      place !== undefined
        ? one.number === place && !body.links.has(one.number)
        : body.links.get(one.number) === update.key,
    );
    if (!entry) {
      return undefined;
    }
    let now = text;
    if (update.name !== undefined && update.name !== entry.title) {
      const renamed = apply({ body: now, registration: undefined, bodyName: '', open: true }, 'setTitle', entry.id, {
        title: update.name,
      });
      if (renamed.body !== undefined) {
        now = renamed.body;
      }
    }
    if (update.newId) {
      now = withLink(now, entry.number, update.newId);
    }
    return now;
  },
  accepts: id => ID.test(id),
};
