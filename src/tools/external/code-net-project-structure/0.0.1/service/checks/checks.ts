/* What is wrong in the file of a project's structure beside what keeps its tool from reading it: ids that are held
   twice, a figure nobody knows, an arrow that leads from or to nothing (client/operations.ts, findingsOf), which the
   canvas also lists while it shows, and a type its C# file does not declare any more. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { typesInSource } from '../../../../../libraries/library-dotnet/0.0.1/public';
import { findingsOf, missingSaid } from '../../client/operations';
import type { StructureDocument } from '../../document';

export const checks: DocumentChecks = async ({ document, beside }) => {
  const doc = document as StructureDocument;
  const found = findingsOf(doc).map(finding => finding.message);
  if (beside) {
    const declared = new Map<string, ReadonlySet<string>>();
    for (const one of doc.elements) {
      if (one.is !== 'type') {
        continue;
      }
      let types = declared.get(one.file);
      if (!types) {
        /* a file that is not there declares nothing */
        const text = (await beside(one.file).catch(() => undefined)) ?? '';
        types = new Set(typesInSource(text).map(type => type.fullName));
        declared.set(one.file, types);
      }
      if (!types.has(one.type)) {
        found.push(missingSaid(one.type, one.file));
      }
    }
  }
  return said(found);
};
