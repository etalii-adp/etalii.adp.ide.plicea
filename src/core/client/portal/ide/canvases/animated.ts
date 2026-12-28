/* Whether moving between items and levels is animated (a short zoom when going deeper or higher, a short slide between
   neighbours): turned on or off by the button at the bottom right of the canvas, the View menu and the button a tool
   shows beside its zoom (ToolHost.shell.animate). The canvas draws its button again whenever it changes. */
import { personal } from '../../../../storage';
import { state } from '../state';

let drawn = (): void => {
  /* nothing to do */
};
/** What draws again the buttons that say whether moving is animated: the canvas's. */
export function onAnimated(draw: () => void): void {
  drawn = draw;
}
/** Turns animated moving on or off, and keeps that for the person. */
export function toggleAnimated(): void {
  state.animated = !state.animated;
  drawn();
  personal.set({ anim: state.animated });
}
