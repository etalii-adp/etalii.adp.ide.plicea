/* What is wrong in the file of a diagram: what of it cannot be read, and what goes wrong in the program it was read of,
   as a class nothing is registered for. The service checks it whenever the file changes (src/core/platform/kind.ts,
   ToolNamed.keeps), so the Problems list it whether the diagram is open or not. What is worth knowing and no fault is
   said by the diagram while it shows. */
import type { Finding, FindingChecks } from '../../../../core/platform/service/statement';
import { notesFound } from '../../../../core/platform/service/notes/checks';
import { cardsOf } from './composition';
import { examined, problemSaid } from './composition/examined';
import { readDependencies } from './kept';
import type { DependenciesLanguage } from './language';

/* how many are said at most: a program of which much is not understood says the same over and over */
const MOST = 100;

export const dependenciesChecks =
  (language: DependenciesLanguage): FindingChecks =>
  ({ text }) => {
    const { document, wrong } = readDependencies(text);
    /* the tools of all languages keep a file of one name, and each checks what is of its own language */
    if (document.language && document.language !== language.id) {
      return [];
    }
    const compositions = examined(document, cardsOf(document), language.lives);
    return [
      ...wrong.map((one): Finding => ({ message: `${one}.`, severity: 'error' })),
      ...notesFound(document.freeNotes).map((message): Finding => ({ message, severity: 'error' })),
      ...compositions.problems.flatMap((one): Finding[] =>
        one.severity === 'info' ? [] : [{ message: problemSaid(one, document, compositions), severity: one.severity }],
      ),
    ].slice(0, MOST);
  };
