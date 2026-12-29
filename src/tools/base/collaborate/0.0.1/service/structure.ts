/* How a level of the hierarchy is shared by a collaboration: its canvas (canvas.ts), with every item under it whose
   tool collaborates (Peter, 2026-12-07). The solution, an area and a group are system tools, which cannot be taken
   away and so need nothing that can: their sharing is collaborate's own, and goes with it (etalii.adp spec 113). */
import type { SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import { canvasForm } from './canvas';

export const LEVELS: readonly SharedForm[] = [
  canvasForm('structure-solution', 'adp/structure-solution@0.0.1', 'project'),
  canvasForm('structure-area', 'adp/structure-area@0.0.1', 'area'),
  canvasForm('structure-group', 'adp/structure-group@0.0.1', 'group'),
];
