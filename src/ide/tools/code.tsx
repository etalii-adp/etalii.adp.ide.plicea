/* What the plain text editor looks like: the text as highlighted lines. */
import type { VNode } from 'preact';
import type { DifferenceLine } from './difference';

/* The highlighted lines of a text. The highlighter (code.ts) marks a text up as the text of HTML, so the lines are
   handed to the element as that. */
export const CodeLines = ({ lines }: { lines: string }): VNode => (
  <div class="code" tabindex={0} dangerouslySetInnerHTML={{ __html: lines }} />
);

/* what a person is asked when the file they are editing changed on disk */
export interface OnDisk {
  /* what the file is called */
  name: string;
  /* the difference between the file as it is on disk and the text here, where it is being shown */
  difference: readonly DifferenceLine[] | null;
  show: () => void;
  load: () => void;
  keep: () => void;
}
/* The text of a file as it is typed in: the highlighted lines, and over them a field of the same size and the same
   letters whose own text does not show, so that what is typed is what is marked. Where the file changed on disk in
   the meantime, a line above says so and offers what can be done; nothing is written until one of them is chosen. */
export const CodeEditor = ({
  text,
  lines,
  onDisk,
  type,
  press,
  leave,
}: {
  text: string;
  lines: string;
  onDisk: OnDisk | null;
  type: (text: string) => void;
  press: (event: KeyboardEvent) => void;
  leave: () => void;
}): VNode => (
  <div class="tool">
    {onDisk ? (
      <div class="disabled-by on-disk" role="alert">
        <span>
          {onDisk.name} changed on disk since it was opened here. The text here is kept, and nothing was written.
        </span>
        <button class="btn" type="button" onClick={onDisk.show}>
          {onDisk.difference ? 'Hide Difference' : 'Show Difference'}
        </button>
        <button class="btn" type="button" onClick={onDisk.load}>
          Load from Disk
        </button>
        <button class="btn" type="button" onClick={onDisk.keep}>
          Keep Mine
        </button>
      </div>
    ) : null}
    {onDisk?.difference ? (
      <div key="difference" class="code difference" tabindex={0} aria-label="On disk, and here">
        {onDisk.difference.map(line => (
          <div class={line.mark === '-' ? 'theirs' : line.mark === '+' ? 'mine' : line.mark === '…' ? 'left-out' : ''}>
            <b>{line.mark}</b>
            {line.text}
          </div>
        ))}
      </div>
    ) : (
      <div key="editing" class="code editing">
        <section class="typing">
          <section class="lines" aria-hidden="true" dangerouslySetInnerHTML={{ __html: lines }} />
          <textarea
            class="typed"
            aria-label="Text"
            spellcheck={false}
            autocomplete="off"
            wrap="off"
            value={text}
            onInput={event => type(event.currentTarget.value)}
            onKeyDown={press}
            onBlur={leave}
          />
        </section>
      </div>
    )}
  </div>
);

/* unshown says why a file has no text to show, and no lines means the text is on its way */
export const Code = ({ unshown, lines }: { unshown: string | null; lines: string | undefined }): VNode => (
  <div class="tool">
    {unshown !== null ? <div class="hint">{unshown}</div> : lines === undefined ? '' : <CodeLines lines={lines} />}
  </div>
);
