/* How a component is shared by a collaboration (spec 102, as etalii.adp spec 124 applies it): its canvas, as that of a
   group, with the state of its check. Its files stay at the host, which checks and builds them. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { kind } from '../../tool';

export const form: Sharing = kit => kit.canvasForm(kind.name, `adp/${kind.called}@0.0.1`, 'component');
