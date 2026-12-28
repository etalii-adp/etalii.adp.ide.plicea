/* What the page knows of the tool Workspace before it opens: nothing but where it is. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not open. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./opened.tsx'));
