/* What is wrong in the file of a validation procedure beside what keeps its tool from reading it: a row without its
   three parts, and a result that is none of Passed, Failed and Not run. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { rowChecks } from '../../../../../base/library-designers/0.0.1/service/public';

export const checks: DocumentChecks = rowChecks;
