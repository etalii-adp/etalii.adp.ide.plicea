/* What is wrong in an .adpt file, checked on the service whenever the file changes: what no tool can be made of. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOf, isBuilderDocument } from '../../format/findings';

export const checks: FindingChecks = ({ document }) => (isBuilderDocument(document) ? findingsOf(document) : []);
