/* What the plain text editor looks like: the text as highlighted lines. */
import type { VNode } from 'preact';

/* The highlighted lines of a text. The highlighter (code.ts) marks a text up as the text of HTML, so the lines are
   handed to the element as that. */
export const CodeLines = ({ lines }: { lines: string }): VNode => (
  <div class="code" tabindex={0} dangerouslySetInnerHTML={{ __html: lines }} />
);

/* unshown says why a file has no text to show, and no lines means the text is on its way */
export const Code = ({ unshown, lines }: { unshown: string | null; lines: string | undefined }): VNode => (
  <div class="tool">
    {unshown !== null ? <div class="hint">{unshown}</div> : lines === undefined ? '' : <CodeLines lines={lines} />}
  </div>
);
