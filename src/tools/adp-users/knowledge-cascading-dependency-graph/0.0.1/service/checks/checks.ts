/* What is wrong in a cascading dependency graph's .adp beside what keeps its tool from reading it, which its form on
   disk says with the line it is on (disk/disk.ts, read by the grammar of disk/grammar.ts): ids two of its elements or
   dependencies have, dependencies that name no element, an element itself or the same two as one before, and warning
   thresholds that are never reached (client/operations.ts, findingsOf), which the graph also lists while it shows. The
   service runs it whenever the file is another, whoever changed it. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../client/operations';
import { readCascading } from '../../disk/disk';
import type { CascadingDocument } from '../../document';

export const checks: DocumentChecks = ({ document, text }) => {
  if (document !== undefined) {
    return said(findingsOf(document as CascadingDocument).map(finding => finding.message));
  }
  const read = readCascading(text);
  return said('error' in read ? [read.error] : findingsOf(read.graph).map(finding => finding.message));
};
