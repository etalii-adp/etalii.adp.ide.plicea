/* What the parts of the page of a report share. */
import type { Scene } from '../scene';
import { saidOf } from '../properties';

/* the scene of the report as it is drawn, or why it cannot be */
export function drawnScene(draw: () => Scene | undefined): { scene?: Scene | undefined; failure?: string } {
  try {
    return { scene: draw() };
  } catch (error) {
    return { failure: saidOf(error) };
  }
}
