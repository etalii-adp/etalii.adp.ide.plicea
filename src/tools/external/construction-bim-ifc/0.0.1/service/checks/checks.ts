/* What is wrong in the file of a BIM Model, checked on the service whenever the file changes (../../format/findings.ts). */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOf } from '../../format/findings';

export const checks: FindingChecks = ({ text, name }) =>
  findingsOf(text, name).map(({ severity, message, line }) => ({ severity, message, line }));
