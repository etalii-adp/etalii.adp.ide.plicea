/* What a test folder note's files hold that they may not, taken together (src/core/platform/service/statement.ts,
   FolderChecks), so that a test sees every face such a check has: a line `see <path>` names a file that has to be there, `real <path>` warns of where one really is,
   `wrong` is a warning of its place, `none` in the notes is one of the item, and `throw` has the check itself fail. */
import type { FolderChecks, FolderFinding } from '../../../../../../../src/core/platform/service/statement';

export const folderChecks: FolderChecks = async ({ files, read, real, settings, signal }) => {
  if (settings.check === false) {
    return { findings: [], state: 'off' };
  }
  const findings: FolderFinding[] = [];
  const missing: string[] = [];
  for (const path of (await files()).filter(name => name.endsWith('.txt'))) {
    const text = await read(path);
    for (const [at, line] of (typeof text === 'string' ? text.split('\n') : []).entries()) {
      if (signal.aborted) {
        break;
      }
      const linked = /^real (.+)$/.exec(line)?.[1];
      if (linked) {
        findings.push({ path, severity: 'warning', message: `This note is wrong: ${await real(linked)}.` });
      }
      const seen = /^see (.+)$/.exec(line)?.[1];
      if (seen && (await read(seen)) === undefined) {
        missing.push(seen);
        findings.push({
          path,
          line: at + 1,
          column: 5,
          severity: 'error',
          code: 'NOTE1',
          message: `${seen} is not there.`,
        });
      } else if (line === 'wrong') {
        findings.push({ path, line: at + 1, column: 1, severity: 'warning', message: 'This note is wrong.' });
      } else if (line === 'none') {
        findings.push({ path: '', severity: 'warning', message: 'It holds none.' });
      } else if (line === 'throw') {
        throw new Error('the notes threw');
      }
    }
  }
  const errors = findings.filter(one => one.severity === 'error').length;
  return { findings, state: { errors, warnings: findings.length - errors, missing, by: 'Notes 1.0' } };
};
