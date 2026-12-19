/* What is wrong in a requirement document, as the designer's definition says it (etalii.adp
   definitions/designers/hierarchical-requirement.md, "Findings"): a first line that does not say what the file is, a
   bullet that is no entry, an entry without a number or with a number another has, a requirement outside an item, an
   entry without a title, and a reference or an assessment that names no entry. Each is listed in the Problems with
   its line, whoever changed the file: the designer, an agent, git or an editor outside Plicea. The registration beside
   the file is checked with it: one that cannot be read is said too. */
import type { Finding, FindingChecks } from '../../../../../core/platform/service/statement';
import { readBody } from '../../format/body';
import { fromFormer } from '../../format/former';
import { readRegistration, registrationPath } from '../../format/registration';

export const checks: FindingChecks = async ({ text, name, beside }) => {
  /* a file still in the form the tool had before is no fault: the designer reads it, and writes it anew */
  if (fromFormer(text) !== undefined) return [];
  const found: Finding[] = readBody(text).findings.map(finding => ({
    message: finding.message,
    severity: finding.severity === 'error' ? 'error' : 'warning',
    line: finding.line,
  }));
  const registration = name && beside ? await beside(registrationPath(name)) : undefined;
  if (registration !== undefined && readRegistration(registration).unreadable)
    found.push({
      message: `${registrationPath(name!)} is not the registration of this document: its first line names another designer. The lists, filters and widths it would hold are not read.`,
      severity: 'warning',
    });
  return found;
};
