/* How a source project is shared by a collaboration (spec 102): its canvas, with the items under it whose tools collaborate. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.canvasForm('application-project', 'adp/application-project@0.0.1', 'source project');
