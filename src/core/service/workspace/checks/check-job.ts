/* One check of one file: what the tool of a file finds wrong in it, as a job that is asked for and answered as plain
   data, so that it can be done in a worker beside the service (worker/check-worker.ts) as well as in the service's own thread
   (ask-check.ts). First whether the tool reads the file at all, and then what its checks find in it. */
import type { LoadedCode } from '../../../loader/set';
import type { TextForm } from '../../../platform/disk';
import type { Finding, ToolService } from '../../../platform/service/statement';
import { spelledNow } from '../../../platform/texts/former-keys';

/* what a check of a tool found in a file: a sentence, or a finding with how bad it is and where (DocumentChecks) */
export type CheckFound = string | Finding;

/** The files beside an element, by their paths from the folder the element's file is in: as text (beside) or as their
    bytes (besideBytes), or undefined where one is not there, is no text where text is asked for, or would lie outside
    the project. */
export interface BesideReader {
  beside: (path: string) => Promise<string | undefined>;
  besideBytes: (path: string) => Promise<Uint8Array | undefined>;
}

/** A file to check: its text, the start of one that is no text, or its document where that was read already. */
export interface CheckJob {
  /* the tool that checks it, by its folder */
  readonly tool: string;
  /* the name of the file, as score.ly */
  readonly name: string;
  readonly text?: string;
  readonly start?: Uint8Array;
  readonly document?: unknown;
  readonly keys?: Readonly<Record<string, string>>;
  readonly settings?: Readonly<Record<string, unknown>>;
  /* whether the tool has to read it: what it cannot read is a fault then, and is checked no further */
  readonly strict?: boolean;
}
/** What a check came to: why the tool cannot read the file, or what it found in one that it reads. */
export interface CheckResult {
  readonly fault?: string;
  readonly found: readonly CheckFound[];
}
/** What of a tool a check is done with. */
export interface CheckingTool {
  /* how the text of its file is read, where that is no JSON */
  readonly form?: TextForm<object> | undefined;
  readonly reads?: ((document: unknown) => string | undefined) | undefined;
  readonly checks?: ToolService['checks'];
}

export const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* the document of a file; or why it cannot be read, in words */
function documentOf({ form }: CheckingTool, job: CheckJob): { document?: unknown } | { error: string } {
  if (job.document !== undefined || job.text === undefined) {
    return { document: job.document };
  }
  if (!job.text.trim()) {
    return { error: 'It is empty.' };
  }
  try {
    return { document: form ? form.read(job.text) : spelledNow(JSON.parse(job.text)) };
  } catch (error) {
    return { error: form ? wordsOf(error) : `It is not JSON: ${wordsOf(error)}` };
  }
}

/** Does a check with what its tool has. A check that fails says so, and stops nothing. */
export async function checkedWith(tool: CheckingTool, job: CheckJob, beside?: BesideReader): Promise<CheckResult> {
  const read = documentOf(tool, job);
  if (job.strict) {
    const fault = 'error' in read ? undefined : tool.reads?.(read.document);
    if ('error' in read || fault) {
      return { fault: 'error' in read ? read.error : `It is not what its tool reads: ${fault}.`, found: [] };
    }
  }
  /* an empty file is a document nothing was written of yet, which its tool reads as it starts */
  if (!tool.checks || (job.document === undefined && !job.start && !job.text?.trim())) {
    return { found: [] };
  }
  const { text = '', start, name, keys, settings } = job;
  /* a file that is not JSON is read by the check itself, as its tool reads it */
  const document = 'error' in read ? undefined : read.document;
  try {
    const found = await tool.checks({
      text,
      name,
      ...(start ? { start } : {}),
      ...(keys ? { keys } : {}),
      ...(settings ? { settings } : {}),
      ...(document !== undefined ? { document } : {}),
      ...beside,
    });
    return { found };
  } catch (error) {
    return { found: [`it could not be checked: ${wordsOf(error)}`] };
  }
}

/* ---- what goes between the service and the worker --------------------------------------------------------------- */

/** Something a check needs that only the service can give: a file beside the one it checks, or the code of a tool, by
    its path among the packages or, of a version that was loaded, by its key. */
export interface CheckNeed {
  readonly of: 'beside' | 'besideBytes' | 'packaged' | 'loaded';
  readonly name: string;
}
/** What the worker is asked: whether it is there, to begin a check, or to go on with one now that what it needed is
    there. */
export type CheckAsked =
  | { readonly there: true }
  | { readonly run: number; readonly job: CheckJob; readonly loaded: ReadonlyArray<Omit<LoadedCode, 'text'>> }
  | { readonly run: number; readonly given: ReadonlyArray<{ readonly need: CheckNeed; readonly value: unknown }> };
/** What it answers: what the check came to, what it needs before it goes on, or that it knows nothing of the check, as
    one that was begun in a worker that has ended since. */
export type CheckAnswered =
  { readonly result: CheckResult } | { readonly needs: readonly CheckNeed[] } | { readonly unknown: true };
