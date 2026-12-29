/* What a build or a run of tests found wrong, as the Problems list it, each opening the file it names. */
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import type { Diagnostic, Result } from '../results';

/** The problems of the code of an item, said as its language says them. */
export const problemsOf = <One extends Diagnostic>(
  host: ToolHost,
  item: Item,
  found: readonly One[],
  said: (one: One) => string,
): ToolProblem[] =>
  found.map(one => {
    const file = one.file ? host.hierarchy.byPath(item, one.file) : undefined;
    return {
      severity: one.severity,
      message: said(one),
      select: file
        ? () => {
            host.shell.openDoc(file, 'text');
          }
        : undefined,
    };
  });

/** The tests that failed, each a problem of the item they ran from, which opens the file it failed in where it says it,
    else the item's Tests view. */
export const failuresOf = (host: ToolHost, item: Item, results: readonly Result[]): ToolProblem[] =>
  results
    .filter(one => one.outcome === 'failed')
    .map(one => ({
      severity: 'error' as const,
      message: `The test ${one.name} failed${one.message ? `: ${one.message.split('\n')[0]}` : '.'}`,
      select: () => {
        const file = one.place ? host.hierarchy.byPath(item, one.place.replace(/(?::\d+){1,2}$/, '')) : undefined;
        host.shell.openDoc(file ?? item, file ? 'text' : 'tests');
      },
    }));
