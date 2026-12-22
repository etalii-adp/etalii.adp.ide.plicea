/* What the page knows of the Tests view before it shows one: the view is loaded the first time a solution, a project or
   a folder is shown as Tests (opened.tsx), so that a page loads none of it until then. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));
