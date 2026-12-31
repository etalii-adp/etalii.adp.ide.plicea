/* What is wrong in a path dependency graph's .adp beside what keeps its tool from reading it: ids given twice, ways and
   gravity that name what is not there, and doors that cannot both have become the main path (format/findings.ts),
   which the graph also lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { PathDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as PathDocument).map(finding => finding.message));
