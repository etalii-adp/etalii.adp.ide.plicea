/* The files a program of Node.js is debugged in: TypeScript, which Node.js runs as it is, and JavaScript, in each of the
   module forms. A breakpoint is set in any of them, wherever it is in the package, since a program runs the code of the
   packages it uses too. */
export const NODE_DEBUGS = ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'] as const;
