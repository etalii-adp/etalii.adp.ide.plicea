/* How a web application is shared by a collaboration (spec 102): its canvas, with the items under it whose tools collaborate. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.canvasForm('application-web', 'adp/application-web@0.0.1', 'web application');
