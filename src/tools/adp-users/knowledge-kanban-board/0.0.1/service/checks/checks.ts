/* What is wrong in a Kanban board's .adp beside what keeps its tool from reading it (format/findings.ts), which the board
   also lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/findings';
import type { KanbanDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as KanbanDocument).map(finding => finding.message));
