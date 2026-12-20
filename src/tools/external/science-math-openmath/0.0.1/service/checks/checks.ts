/* What is wrong in an OpenMath sheet, checked on the service whenever the file changes (format/findings.ts), with the
   dictionaries the designer carries: each finding is said on the line it is written in, and shows in the Problems. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { carriedIndex } from '../../format/dictionaries';
import { findingsOf } from '../../format/findings';

export const checks: FindingChecks = file =>
  findingsOf(file.text, carriedIndex()).map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
