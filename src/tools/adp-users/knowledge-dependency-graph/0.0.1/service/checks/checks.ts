/* What is wrong in a dependency graph's .dgr beside what keeps its tool from reading it, as ADP's dependency graph
   says it: ids, and dependencies that name no node or a node itself (client/operations.ts, findingsOf), which the
   graph also lists while it shows. A graph of the form Plicea had before is read as one of now. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { current, findingsOf } from '../../client/operations';
import type { DependencyDocument, EarlierDependencyDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(current(document as DependencyDocument | EarlierDependencyDocument)).map(finding => finding.message));
