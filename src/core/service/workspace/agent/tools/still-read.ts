/* Holds what a function of a tool makes of a document to being read again before it is written. A function checks what it
   was given, and one that misses something, as a name with a sign the format takes for its own, would leave a file its
   tool no longer opens, which nobody can repair but in its text. What is wrong in a document that is read, as a job that
   has no steps yet, is no reason: it is a step on the way, and Problems says it. */
import type { AgentForm } from '../../../../platform/service/agent';
import { Refused } from '../../../../storage/backend';
import { userTools } from '../../../../loader/set';

/* what keeps the tool of a kind from reading a text */
function unreadIn(form: AgentForm<unknown>, kind: string | undefined, text: string): string | undefined {
  try {
    const document = form.read(text);
    const reads = typeof document === 'string' ? undefined : userTools().reads[kind ?? ''];
    return form.unread?.(document) ?? reads?.(document);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** The text a function made of a document, as it was given: refused where the document could be read before it and no
    longer can be after it, in words the agent can go on with. */
export function stillRead(form: AgentForm<unknown>, kind: string | undefined, was: string, now: string): string {
  const fault = now === was ? undefined : unreadIn(form, kind, now);
  if (fault && !unreadIn(form, kind, was)) {
    throw new Refused(
      'invalid',
      `Nothing was changed, because the document could not be read any more after it: ${fault} Call it again with other arguments.`,
    );
  }
  return now;
}
