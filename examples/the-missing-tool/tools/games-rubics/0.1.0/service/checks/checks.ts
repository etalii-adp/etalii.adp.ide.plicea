/* What is wrong in a file of Rubics Cube solver: the service checks it whenever the file changes, whoever changed it, and
   the Problems list what it finds. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { isToolDocument } from '../../document';
import { findingsOf } from '../../model/findings';

export const checks: FindingChecks = ({ document }) => (isToolDocument(document) ? findingsOf(document) : []);
