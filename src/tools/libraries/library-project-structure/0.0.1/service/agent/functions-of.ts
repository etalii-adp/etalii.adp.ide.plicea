/* What the agent can do with the structure of a project. */
import type { StructureLanguage } from '../../language';
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import type { Doc } from './describe';
import { addingFunctions } from './adding-functions';
import { changingFunctions } from './changing-functions';

export const functionsOf = (language: StructureLanguage): ReadonlyArray<AgentFunction<Doc>> => [
  ...addingFunctions(language),
  ...changingFunctions(language),
];
