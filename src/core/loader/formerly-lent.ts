/* The modules Plicea lends the tools under a name they had before (formerly-lent.json): a folder of Plicea that is
   renamed takes nothing away from a tool that was made before that, neither from its package, which the pages and the
   service load, nor from its code, which the Tool builder reads with the same names (scripts/plicea-sources.mjs). */
import formerly from './formerly-lent.json';

/** The modules by the names they have and by those they had. */
export function withFormerNames<M>(modules: Readonly<Record<string, M>>): Record<string, M> {
  const before = Object.entries(formerly).flatMap(([former, now]) => {
    const module = modules[now];
    return module === undefined ? [] : [[former, module] as const];
  });
  return { ...modules, ...Object.fromEntries(before) };
}
