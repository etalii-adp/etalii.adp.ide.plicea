/* What the page knows of the Analysis view before it shows one: the view is loaded the first time a solution or a
   project is shown as Analysis (opened.tsx), so that a page loads none of it until then. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));
