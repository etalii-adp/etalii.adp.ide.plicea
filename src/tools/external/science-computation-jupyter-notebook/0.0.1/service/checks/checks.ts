/* What is wrong in a Jupyter notebook, checked on the service whenever the file changes (etalii.adp spec 123, FR-009
   to FR-011): what nbformat's own schema of the notebook's version refuses, a cell id that is missing or repeated, a
   version older or newer than the editor writes, and a file that is no JSON, each on the line and column where it is
   written (checks/validate.ts). */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOf } from '../../format/validate';

export const checks: FindingChecks = file =>
  findingsOf(file.text).map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
