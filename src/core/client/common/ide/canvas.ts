/* Canvas mode: a card per child item on an infinite plane, with pan, zoom, drag and the tweens between levels. */
import { onAnimated, toggleAnimated } from './animated';
import { paint } from './canvas/render-canvas';

/* what the pointer, the wheel, the keys and the buttons do on the canvas that shows */
/* moving between levels animated or not: the button at the bottom right of the canvas and the View menu say the same,
   and the canvas shows it as it is now (animated.ts) */
export { toggleAnimated };
onAnimated(() => {
  paint();
});
/* shows the selected item as the marked card, on the canvas that shows */
export function markCanvas(): void {
  paint();
}
