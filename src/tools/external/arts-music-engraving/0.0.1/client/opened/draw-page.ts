/* Draws one page of a score, and only the systems that changed. */
import type { Engraved, EngravedPage } from '../engrave/engrave';
import { type Engraving, UNIT } from '../../../../../libraries/library-vexflow/0.0.1/client/public';

/* the systems drawn into a page, by what they show: a system that shows the same after an edit is kept as it was
   drawn and only moved, so that an edit draws again only the systems it changed */
const drawnSystems = new WeakMap<HTMLDivElement, Map<string, HTMLDivElement>>();

const signatures = new WeakMap<object, string>();

/* what a system shows, with the ids of its signs numbered from its own first one: the ids count on through a whole
   engraving, so a system after an edit has others even where it shows the same */
const signatureOf = (sign: object): string => {
  let known = signatures.get(sign);
  if (known === undefined) {
    const ids = new Map<string, string>();
    known = JSON.stringify(sign, (_, value: unknown) => {
      if (typeof value !== 'string' || !/^s\d+$/.test(value)) {
        return value;
      }
      let id = ids.get(value);
      if (id === undefined) {
        ids.set(value, (id = `s${ids.size}`));
      }
      return id;
    });
    signatures.set(sign, known);
  }
  return known;
};

/* draws a page's titles and systems into its element, in VexFlow's units: the page is zoomed as a whole */
export function drawPage(target: HTMLDivElement, page: EngravedPage, engraved: Engraved, engraver: Engraving): void {
  const before = drawnSystems.get(target) ?? new Map<string, HTMLDivElement>();
  const after = new Map<string, HTMLDivElement>();
  const children: HTMLElement[] = [];
  for (const title of page.titles) {
    const line = document.createElement('div');
    line.className = 'me-heading';
    line.textContent = title.text;
    const shift = title.align === 'center' ? '-50%' : title.align === 'right' ? '-100%' : '0';
    line.style.cssText =
      `left:${title.x * UNIT}px;top:${(title.y - title.size) * UNIT}px;font-size:${title.size * UNIT}px;` +
      `transform:translateX(${shift});${title.italic ? 'font-style:italic;' : ''}`;
    children.push(line);
  }
  for (const system of page.systems) {
    const signature = signatureOf(system.sign);
    const kept = before.get(signature);
    if (kept && !after.has(signature)) {
      before.delete(signature);
      after.set(signature, kept);
      const top = Number(kept.dataset.top ?? 0);
      kept.style.left = `${system.x * UNIT}px`;
      kept.style.top = `${(system.y - top) * UNIT}px`;
      children.push(kept);
      continue;
    }
    const place = document.createElement('div');
    place.className = 'me-system';
    /* VexFlow measures what it draws, so the system is drawn where it is in the document */
    target.append(place);
    try {
      const drawn = engraver.draw(place, system.sign);
      drawn.element.setAttribute('viewBox', `0 0 ${system.sign.width * UNIT} ${drawn.height * UNIT}`);
      drawn.element.setAttribute('width', String(system.sign.width * UNIT));
      drawn.element.setAttribute('height', String(drawn.height * UNIT));
      place.dataset.top = String(drawn.top);
      place.style.cssText = `left:${system.x * UNIT}px;top:${(system.y - drawn.top) * UNIT}px`;
      if (!after.has(signature)) {
        after.set(signature, place);
      }
    } catch (error) {
      place.className = 'me-system me-unsaid';
      place.textContent = `Bars ${system.firstBar} to ${system.lastBar} could not be drawn: ${String(error)}`;
      place.style.cssText = `left:${system.x * UNIT}px;top:${system.y * UNIT}px;font-size:${2 * UNIT}px`;
    }
    children.push(place);
  }
  /* the number of every page after the first, at its top, outside the margin */
  if (page.number > 1) {
    const number = document.createElement('div');
    number.className = 'me-number';
    number.textContent = String(page.number);
    const { sheet } = engraved;
    number.style.cssText = `right:${sheet.right * UNIT}px;top:${(sheet.top / 2) * UNIT}px;font-size:${2 * UNIT}px`;
    children.push(number);
  }
  target.replaceChildren(...children);
  drawnSystems.set(target, after);
}
