/* What is wrong in the file of a data pipeline beside what keeps its tool from reading it: a step of a type it does
   not have, and an arrow that leads to no step. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { flowChecks } from '../../../../../base/library-designers/0.0.1/service/public';

export const checks: DocumentChecks = flowChecks('Source', 'Transform', 'Validate', 'Map', 'Sink');
