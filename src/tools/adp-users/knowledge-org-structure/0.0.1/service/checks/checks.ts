/* What is wrong in an organization structure's file beside what keeps its tool from reading it: ids, units that
   belong to a unit that is not there, to themselves or to each other in a loop, and lines that name no unit or a unit
   with itself (client/operations.ts, findingsOf), which the chart also lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../client/folds-lines-and-findings';
import type { OrgDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as OrgDocument).map(finding => finding.message));
