/* What is wrong in the file of a project's structure beside what keeps its tool from reading it: ids that are held
   twice, a figure nobody knows, an arrow that leads from or to nothing (client/operations.ts, findingsOf), which the
   canvas also lists while it shows, and a type its C# file does not declare any more. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { typesInSource } from '../../../../../libraries/library-dotnet/0.0.1/public';
import { findingsOf } from '../../client/operations';
import type { StructureDocument } from '../../document';

export const checks: DocumentChecks = async ({ document, beside }) => {
  const doc = document as StructureDocument;
  const found = findingsOf(doc).map(finding => finding.message);
  if (beside) {
    const declared = new Map<string, ReadonlySet<string> | undefined>();
    for (const one of doc.elements) {
      if (one.is !== 'type') {
        continue;
      }
      if (!declared.has(one.file)) {
        const text = await beside(one.file).catch(() => undefined);
        declared.set(
          one.file,
          text === undefined ? undefined : new Set(typesInSource(text).map(type => type.fullName)),
        );
      }
      const types = declared.get(one.file);
      if (!types) {
        found.push(`The file ${one.file} of "${one.type}" is not there.`);
      } else if (!types.has(one.type)) {
        found.push(`${one.file} does not declare "${one.type}" any more.`);
      }
    }
  }
  return said(found);
};
