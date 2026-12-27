/* What is wrong in a file of CML, checked on the service whenever the file changes (format/findings.ts): where it is no
   well-formed XML or its root is no cml or molecule, an atom that names no element or the id of another, a bond that
   names an atom its molecule does not have or joins an atom with itself, as errors; an atom with more bonds than its
   element takes, a bond order CML does not know, two bonds between the same atoms and an atom with no place, as
   warnings. Each is said on the line it is written in. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOf } from '../../format/findings';
import { readCml } from '../../format/read-cml';

export const checks: FindingChecks = file =>
  findingsOf(readCml(file.text)).map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
