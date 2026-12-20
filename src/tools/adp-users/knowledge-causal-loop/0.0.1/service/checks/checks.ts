/* What is wrong in a causal loop diagram's .cld beside what keeps its tool from reading it: the loops that do not run
   as they say and the variables connected to nothing (client/loops.ts, findingsOf), which the diagram also lists while
   it shows, and ids that more than one variable, loop or scenario carries. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said, twice } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../client/loops';
import type { CausalLoopDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) => {
  const doc = document as CausalLoopDocument;
  const found = findingsOf(doc).map(finding => finding.message);
  twice(doc.variables, 'variables', 'id', found);
  twice(doc.loops, 'loops', 'id', found);
  twice(doc.scenarios, 'scenarios', 'id', found);
  return said(found);
};
