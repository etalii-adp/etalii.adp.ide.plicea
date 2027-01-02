/* What is wrong in a target audience personas diagram's .adp beside what keeps its tool from reading it
   (format/findings.ts), which the diagram also lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { PersonasDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as PersonasDocument).map(finding => finding.message));
