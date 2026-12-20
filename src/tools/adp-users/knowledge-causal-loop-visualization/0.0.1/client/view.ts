/* What the page knows of the visualization before it shows one: the view is loaded the first time a causal loop
   diagram is shown as Visualize (opened.ts), so that a page loads none of it until then. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));
