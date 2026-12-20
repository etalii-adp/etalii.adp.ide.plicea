/* What is wrong in a file of MathML, checked on the service whenever the file changes (format/findings.ts; etalii.adp
   spec 121, FR-038 to FR-040): XML that is not well-formed, an element MathML does not know or with the wrong number of
   children, deprecated markup, ids given twice, and on the canvas a name defined twice, a name used that nothing
   defines (a hint), a label in a justification that names no card and a placeholder left empty. Each is said on the
   line it is written on. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOfText } from '../../format/findings';

export const checks: FindingChecks = file =>
  findingsOfText(file.text).map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
