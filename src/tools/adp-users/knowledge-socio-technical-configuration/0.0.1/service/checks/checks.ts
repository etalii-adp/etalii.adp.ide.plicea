/* What is wrong in a socio-technical configuration's .adp beside what keeps its tool from reading it: ids given twice,
   and segments, elements and likenesses that name what is not there (format/findings.ts), which the configuration also
   lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { ConfigDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as ConfigDocument).map(finding => finding.message));
