/* What is wrong in the file of a values compass beside what keeps its tool from reading it: ids and names given twice, and
   comparisons that name what is not there or are there twice (format/findings.ts), which the compass also lists while it
   shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { CompassDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as CompassDocument).map(finding => finding.message));
