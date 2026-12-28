/* What is wrong in the file of a project's structure beside what keeps its tool from reading it: ids that are held
   twice, a figure nobody knows, an arrow that leads from or to nothing (client/operations.ts, findingsOf), which the
   canvas also lists while it shows, and a type its file does not declare any more. */
import type { DocumentChecks } from '../../../../core/platform/service/statement';
import { said } from '../../../../core/platform/service/checking';
import type { StructureLanguage } from './language';
import { findingsOf, missingSaid } from './operations';
import type { StructureDocument } from './document';
import { ignored } from '../../../../core/log';

export const structureChecks =
  (language: StructureLanguage): DocumentChecks =>
  async ({ document, beside }) => {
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
          const text = (await beside(one.file).catch(ignored('library-project-structure/checks'))) ?? '';
          types = new Set(language.typesIn(text, one.file).map(type => type.fullName));
          declared.set(one.file, types);
        }
        if (!types.has(one.type)) {
          found.push(missingSaid(one.type, one.file));
        }
      }
    }
    return said(found);
  };
