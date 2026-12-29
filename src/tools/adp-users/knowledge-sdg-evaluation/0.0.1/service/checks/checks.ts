/* What is wrong in an SDG evaluation beside what keeps its tool from reading it: what its own parts say of each other
   (format/findings.ts), the document it evaluates that is not there or cannot be read, and passages whose words that
   document no longer holds. The service checks it whenever the evaluation or the document changes. One that names no
   document yet is no fault: its page asks for one. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { isReadable } from '../../disk/values';
import { findingsOf, lostIn } from '../../format/findings';
import { readSource } from '../../format/reading/read';
import { isSdgDocument } from '../collaborate/objects';

export const checks: FindingChecks = async ({ document, besideBytes }) => {
  if (!isSdgDocument(document)) {
    return [];
  }
  const { document: path } = document;
  const found: Finding[] = findingsOf(document).map(({ message }) => ({ message, severity: 'warning' }));
  if (!path) {
    return found;
  }
  if (!isReadable(path)) {
    return [
      ...found,
      { message: `"${path}" cannot be evaluated: its name ends in neither .md, .html nor .pdf`, severity: 'error' },
    ];
  }
  if (!besideBytes) {
    return found;
  }
  const bytes = await besideBytes(path);
  if (!bytes) {
    return [
      ...found,
      { message: `The document "${path}" is not there: choose another in the evaluation`, severity: 'error' },
    ];
  }
  try {
    const source = await readSource(path, bytes);
    return [...found, ...lostIn(document, source).map(({ message }): Finding => ({ message, severity: 'warning' }))];
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return [...found, { message: `The document "${path}" is not shown: ${why}`, severity: 'error' }];
  }
};
