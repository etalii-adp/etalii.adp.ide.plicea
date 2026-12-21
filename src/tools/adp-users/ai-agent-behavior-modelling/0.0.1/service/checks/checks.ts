/* What is wrong in a behavior model, as the diagram's definition says it (etalii.adp
   definitions/diagrams/agent-behavior-modelling.dis, "rules"): an item without a keyword, a second root, a leaf or a
   decorator with children it cannot have, an empty composite and a Retry without attempts. Each is listed in the
   Problems with its line, whoever changed the file: the diagram, an agent, git or an editor outside Plicea. A file
   without a Behavior section is no fault: it is a new one, and the diagram says so over its canvas. The registration
   beside the file is checked with it: one that names another tool is said too. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOf, readBehavior } from '../../format/body';
import { readRegistration, registrationPath } from '../../format/registration';
import { present } from '../../../../../../core/platform/present';

export const checks: FindingChecks = async ({ text, name, beside }) => {
  const found: Finding[] = findingsOf(readBehavior(text))
    .filter(finding => finding.severity !== 'info')
    .map(finding => ({
      message: finding.message,
      severity: finding.severity === 'error' ? 'error' : 'warning',
      line: finding.line + 1,
    }));
  const registration = name && beside ? await beside(registrationPath(name)) : undefined;
  if (registration !== undefined && readRegistration(registration).unreadable) {
    found.push({
      message: `${registrationPath(present(name, 'name'))} is not the registration of this behavior model: its first line names another tool. The places it would hold are not read.`,
      severity: 'warning',
    });
  }
  return found;
};
