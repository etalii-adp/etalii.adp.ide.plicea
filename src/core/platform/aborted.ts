/* Whether what a signal is for was given up, asked anew. The compiler holds what a signal said before an await to be what
   it says after it, so a second `signal.aborted` reads there as one that is never true. */
export function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}
