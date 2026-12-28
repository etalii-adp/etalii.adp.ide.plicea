/* The keys of the canvas. */
import { onCanvas, paint, chooseWay, chosenNow, choose } from './canvas-now';
import { noteKey } from '../notes/press-note';
import { present, nth } from '../../../../../platform/present';
import { pressed } from '../../../keys';
import { KEYS } from '../../../keys/default-keys';
import { act, openedProject, refused } from '../../storage';
import { editable, CANVAS_WAYS } from './edges';
import { wayOfKey } from '../../../tool/kit/controls/select/held-select';
import { ARROWS } from '../../../tool/kit/controls/select';
import { toolboxPart } from '../../window/given-parts';
import { openDoc } from '../../open';

/* The keys of the canvas that are no command of a card's menu: those of a note that is selected, Delete and Escape of
   an arrow that is picked, the key of a way, Escape that selects nothing, the arrows that move the selected cards by
   one, by ten with Shift, and Backspace that goes up a level. Answers whether it took the press. */
export function key(event: KeyboardEvent): boolean {
  const level = onCanvas.live?.level;
  if (!level) {
    return false;
  }
  if (noteKey(event)) {
    return true;
  }
  const canvas = present(onCanvas.live, 'live');
  const picked = canvas.edges.find(edge => edge.key === canvas.picked);
  if (picked && pressed(event, KEYS.remove)) {
    canvas.picked = null;
    const was = [nth(canvas.items, picked.from).id, nth(canvas.items, picked.to).id] as const;
    void act(openedProject().levels.setFlow(level, was, null)).then(() => {
      paint();
    });
    return true;
  }
  if (picked && event.key === 'Escape') {
    canvas.picked = null;
    paint();
    return true;
  }
  const way = editable(level) && wayOfKey(event, CANVAS_WAYS);
  if (way) {
    chooseWay(way);
    return true;
  }
  const selected = chosenNow().filter(id => canvas.items.some(item => item.id === id));
  if (event.key === 'Escape' && selected.length) {
    choose([]);
    return true;
  }
  const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
  if (arrow && selected.length && !toolboxPart().lockedBy(level)) {
    const far = event.shiftKey ? 10 : 1;
    for (const id of selected) {
      const j = canvas.items.findIndex(item => item.id === id);
      canvas.places[j] = { x: nth(canvas.places, j).x + arrow[0] * far, y: nth(canvas.places, j).y + arrow[1] * far };
    }
    paint();
    openedProject()
      .levels.setLayout(level, new Map(canvas.items.map((item, j) => [item.id, nth(canvas.places, j)])))
      .then(() => {
        if (onCanvas.live === canvas) {
          paint();
        }
      }, refused);
    return true;
  }
  if (event.key === 'Backspace' && !event.ctrlKey && !event.altKey && level.parent) {
    openDoc(level.parent, 'canvas');
    return true;
  }
  return false;
}
