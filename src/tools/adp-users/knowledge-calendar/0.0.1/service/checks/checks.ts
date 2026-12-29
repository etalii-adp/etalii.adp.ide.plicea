/* What is wrong in a calendar's .xcl beside what keeps its tool from reading it: entries that say no time they are at,
   or recur in a way that is not understood (format/findings.ts), which the calendar also lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { CalendarDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as CalendarDocument).map(finding => finding.message));
