/* What the page knows of the History view before it shows one: it is loaded the first time a repository is shown so
   (opened.tsx), so that a page loads none of it until then. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));
