/* The tools of this set whose documents a collaboration shares (spec 102), each with how it is shared: from the
   collaborate/ folder of its tool. src/storage/collaborate/forms.ts reads them. */
import type { SharedForm } from '../../../storage/collaborate/forms';
import { form as htmlDocument } from './document-html/collaborate/tools-collaborate';
import { form as markdownDocument } from './document-markdown/collaborate/tools-collaborate';
import { form as causalLoop } from './knowledge-causal-loop/collaborate/tools-collaborate';
import { form as mindMap } from './knowledge-mind-map/collaborate/tools-collaborate';
import { form as area } from './structure-area/collaborate/tools-collaborate';
import { form as group } from './structure-group/collaborate/tools-collaborate';
import { form as solution } from './structure-solution/collaborate/tools-collaborate';
import { form as scribbles } from './knowledge-scribbles/collaborate/tools-collaborate';

export const SHARED: readonly SharedForm[] = [
  scribbles,
  mindMap,
  causalLoop,
  markdownDocument,
  htmlDocument,
  area,
  group,
  solution,
];
