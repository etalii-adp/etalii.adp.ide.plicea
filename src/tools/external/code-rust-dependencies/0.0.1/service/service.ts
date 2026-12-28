/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): reading the source,
   for the page and for the agent, and what is wrong in the file of a diagram. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { dependenciesCalls, dependenciesChecks } from '../../../../libraries/library-dependencies/0.0.1/public';
import { language } from '../format/language';
import { readSource } from './reader';

export const tool = {
  calls: dependenciesCalls(language, readSource),
  checks: dependenciesChecks(language),
} satisfies ToolService;
