/* What is wrong in a timeline's .tml beside what keeps its tool from reading it, as every host says it: the ids, the
   times of each element and the ends of each connection (client/operations.ts, findingsOf), which the timeline also
   lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../client/arrange-and-check';
import type { TimelineDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as TimelineDocument).map(finding => finding.message));
