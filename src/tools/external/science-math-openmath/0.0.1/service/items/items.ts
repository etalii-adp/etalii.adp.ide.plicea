/* The cards, steps and definitions of an OpenMath sheet as Link and search list them (src/core/platform/service/items.ts):
   each by its id in the file; a card named by its label, else by the Popcorn of its first step; a step under its card,
   named by its Popcorn; a definition (an object with an id that assigns a name) named by that name. An item given
   another id takes it in its id attribute, in every reference to it (OMR) and in the cards that go on from it; a card
   renamed elsewhere takes the new name as its label. An id of OpenMath is an XML name: a letter or _, then letters,
   digits, _, - and dots. Nothing here reads a disk. */
import type { ItemsForm, LinkableItem } from '../../../../../../core/platform/service/items';
import {
  boundName,
  isSymbol,
  readOpenMath,
  walked,
  withCardMarks,
} from '../../../../../libraries/library-math/0.0.1/public';
import { notationsOf } from '../../format/notations';
import { popcornOf } from '../../format/popcorn-of';
import { readSheet, sheetText, stepMeaning } from '../../format/sheet';
import { nonEmpty } from '../../../../../../core/platform/present';

const ID = /^[A-Za-z_][\w.-]{0,63}$/;
const short = (text: string | undefined, fallback: string): string =>
  !text ? fallback : text.length > 60 ? `${text.slice(0, 57)}…` : text;
const escapedPattern = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items(text) {
    const notations = notationsOf();
    const read = readSheet(text, notations);
    if (read.unreadable) {
      return [];
    }
    const found: LinkableItem[] = [];
    const seen = new Set<string>();
    for (const card of read.sheet.cards) {
      const steps = card.steps.map(step => ({ step, om: stepMeaning(step, notations).om }));
      const name = nonEmpty(card.label) ?? short(steps[0] ? popcornOf(steps[0].om) : undefined, card.id);
      if (read.form === 'sheet') {
        found.push({ key: card.id, ...(ID.test(card.id) ? { id: card.id } : {}), name, path: [], what: 'Card' });
        seen.add(card.id);
      }
      for (const { step, om } of steps) {
        if (read.form === 'sheet') {
          found.push({
            key: step.id,
            ...(ID.test(step.id) ? { id: step.id } : {}),
            name: short(popcornOf(om), step.id),
            path: [name],
            what: 'Step',
          });
          seen.add(step.id);
        }
        for (const { om: one } of walked(om)) {
          if (!one.id || seen.has(one.id)) {
            continue;
          }
          seen.add(one.id);
          const assigned = one.kind === 'OMA' && isSymbol(one.head, 'prog1', 'assignment') ? one.args[0] : undefined;
          const defined = assigned ? (assigned.kind === 'OMV' ? assigned.name : boundName(assigned)) : undefined;
          found.push({
            key: one.id,
            id: one.id,
            name: defined ?? short(popcornOf(one), one.id),
            path: [name],
            what: defined ? 'Definition' : 'Term',
          });
        }
      }
    }
    return found;
  },
  update(text, update) {
    if (readOpenMath(text).fault) {
      return undefined;
    }
    const known = new RegExp(`\\bid=(["'])${escapedPattern(update.key)}\\1`);
    if (!known.test(text)) {
      return undefined;
    }
    let now = text;
    if (update.newId) {
      const id = escapedPattern(update.key);
      now = now
        .replace(new RegExp(`\\bid=(["'])${id}\\1`, 'g'), `id=$1${update.newId}$1`)
        .replace(new RegExp(`\\bhref=(["'])#${id}\\1`, 'g'), `href=$1#${update.newId}$1`)
        .replace(
          new RegExp(`(<OMS\\s+cd=(["'])plicea_sheet1\\2\\s+name=(["'])from\\3\\s*/>\\s*<OMSTR>)${id}(</OMSTR>)`, 'g'),
          `$1${update.newId}$4`,
        );
    }
    if (update.name !== undefined) {
      const notations = notationsOf();
      const read = readSheet(now, notations);
      const card = read.sheet.cards.find(one => one.id === (update.newId ?? update.key));
      if (card && read.form === 'sheet') {
        now = sheetText(read, withCardMarks(read.sheet, card.id, { label: update.name || null }), notations);
      }
    }
    return now;
  },
  accepts: id => ID.test(id),
};
