/* A module of the packages of the tools run from its text, where it cannot be imported by an address: the program started
   as one executable (service-exe.mjs) imports no module of its own but Node's, so a package is run as the body of a
   function. The build makes each one a module that imports nothing, since Plicea lends it what it takes, and that ends in
   its exports (scripts/tool-package.mjs, tool-index.mjs). The body is that of an async function, so a package that
   waits at its top, as one that compiles WebAssembly does (library-xsd), is run as a module would be. */
import { present } from '../platform/present';

const waits = async (): Promise<void> => {
  await Promise.resolve();
};
const AsyncFunction = waits.constructor as new (body: string) => () => Promise<unknown>;
const NAMED_EXPORTS = /\nexport\s*\{([^}]*)\};?\s*$/;
const DEFAULT_EXPORT = /^export default /;

/** Runs the text of a module the build made, and answers what it exports; `name` is what an error calls it. */
export function moduleOf(code: string, name: string): unknown {
  const named = NAMED_EXPORTS.exec(code);
  if (named) {
    const exported = present(named[1], 'named[1]')
      .split(',')
      .map(one => one.trim())
      .filter(Boolean)
      .map(one => {
        const [local, as = local] = one.split(/(?<!\s)\s+as\s+/);
        return `${JSON.stringify(as)}: ${local}`;
      });
    // oxlint-disable-next-line no-new-func -- the code is a package the build made, carried inside the program
    return new AsyncFunction(`"use strict";\n${code.slice(0, named.index)}\nreturn { ${exported.join(', ')} };`)();
  }
  if (code.startsWith('export default ')) {
    /* an index of the packages: tool-index.mjs writes what it exports as JSON */
    return { default: JSON.parse(code.replace(DEFAULT_EXPORT, '').replace(/;\s*$/, '')) as unknown };
  }
  throw new Error(`${name} is no module the program can run`);
}
