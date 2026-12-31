/* What is wrong in a tension graph's file beside what keeps its tool from reading it: ids given twice, and wishes,
   influences and attempts that name what is not there (format/findings.ts), which the graph also lists while it
   shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { TensionDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as TensionDocument).map(finding => finding.message));
