/* What the worker of the HTML language is asked (worker/worker.ts): plain data, copied from the service's thread to the
   worker's. The positions and what is answered are those of the Language Server Protocol, lines and characters from
   0, so that the IDE's part for languages reads them as it reads any language service's. */
export interface HtmlPosition {
  readonly line: number;
  readonly character: number;
}

/** What the worker is asked: what is wrong in a text, what a place may hold, or what is at a place. */
export type HtmlAsked =
  | { readonly do: 'check'; readonly text: string }
  | { readonly do: 'complete' | 'describe'; readonly text: string; readonly position: HtmlPosition };

/** The name the worker is asked by: the tool's own folder. */
export const WORKER = 'language-html';
/** The most that is answered of one text. */
export const MOST_FINDINGS = 200;
export const MOST_OFFERED = 100;
