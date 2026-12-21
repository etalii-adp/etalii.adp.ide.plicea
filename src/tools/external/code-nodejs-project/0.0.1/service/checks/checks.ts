/* What is wrong in a Node.js project's package.json, checked on the service whenever the file changes (library-nodejs,
   readPackageJson): where it is no JSON or no object of it, a script or a dependency of the wrong form, as errors; a
   name npm takes no package by, a version that is no semantic version, and a dependency named twice, as warnings. Each
   is said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { readPackageJson } from '../../../../../libraries/library-nodejs/0.0.1/public';

export const checks: FindingChecks = file =>
  readPackageJson(file.text).findings.map((finding): Finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
