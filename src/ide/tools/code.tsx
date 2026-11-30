/* What the plain text editor looks like: the text as highlighted lines. */
import type { VNode } from 'preact';

/* The highlighted lines of a text. The highlighter (code.ts) marks a text up as the text of HTML, so the lines are
   handed to the element as that. */
export const CodeLines = ({ lines }: { lines: string }): VNode => (
  <div class="code" tabindex={0} dangerouslySetInnerHTML={{ __html: lines }} />
);

/* binary names a file that has no text, and no lines means the text is on its way */
export const Code = ({ binary, lines }: { binary: string | null; lines: string | undefined }): VNode => (
  <div class="tool">
    {binary !== null ? (
      <div class="hint">{`${binary} is a binary file, so there is no text to show.`}</div>
    ) : lines === undefined ? (
      ''
    ) : (
      <CodeLines lines={lines} />
    )}
  </div>
);
