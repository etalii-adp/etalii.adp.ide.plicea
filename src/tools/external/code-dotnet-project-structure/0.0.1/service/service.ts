/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService), as every project
   structure does, for its own language: gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import {
  structureAgent,
  structureChecks,
  structureItems,
  structureSharing,
} from '../../../../libraries/library-project-structure/0.0.1/public';
import { form } from '../disk/disk';
import { language } from '../format/language';

export const agent = structureAgent(language, form.text);
export const checks = structureChecks(language);
export const items = structureItems(form.text);

export const tool = {
  collaborate: structureSharing(language, form.text),
  agent,
  checks,
  items,
} satisfies ToolService;
