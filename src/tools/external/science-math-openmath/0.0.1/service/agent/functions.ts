/* What the agent can do with an OpenMath sheet. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import type { Doc } from './describe';
import { formulaFunctions } from './formula-functions';
import { cardFunctions } from './card-functions';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...formulaFunctions, ...cardFunctions];
