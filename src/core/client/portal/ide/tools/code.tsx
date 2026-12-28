/* What the plain text editor looks like: the text as highlighted lines. */
import type { VNode } from 'preact';
import { SkeletonLines } from '../window/skeleton.tsx';
import { ChangedWords } from './compare/changed-words.tsx';
import type { Blame, OnDisk } from './code-shared';
import type { Underline } from './code-marks';
import { REGION } from '../../tool/kit';

/* The highlighted lines of a text. The highlighter (code.ts) marks a text up as the text of HTML, so the lines are
   handed to the element as that. */
export const CodeLines = ({ lines }: { lines: string }): VNode => (
  <div class="code" role={REGION} aria-label="Text" tabindex={0} dangerouslySetInnerHTML={{ __html: lines }} />
);

const BlameColumn = ({ blame }: { blame: Blame }): VNode => (
  <section class="blame" aria-label="Annotations">
    {blame.lines.map(line =>
      line ? (
        <button
          type="button"
          data-h={line.hash}
          title={line.message}
          onClick={() => {
            blame.show(line.hash);
          }}
        >
          <time>{line.date}</time>
          <span>{line.author}</span>
        </button>
      ) : (
        <i />
      ),
    )}
  </section>
);

/* The text of a file as it is typed in: the highlighted lines, and over them a field of the same size and the same
   letters whose own text does not show, so that what is typed is what is marked. Where the file changed on disk in
   the meantime, a line above says so and offers what can be done; nothing is written until one of them is chosen. */
export const CodeEditor = ({
  text,
  lines,
  look,
  onDisk,
  blame,
  marks,
  menu,
  type,
  press,
  leave,
}: {
  text: string;
  lines: string;
  /* the class the colors of its language have, where it has any of its own (looks.ts) */
  look: string;
  onDisk: OnDisk | null;
  /* the annotations beside the lines, where they are asked for, and what a right click beside the text asks */
  blame: Blame | null;
  /* what the language service of the file found in it, as the pieces of lines that are underlined */
  marks: readonly Underline[];
  menu: (event: MouseEvent) => void;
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
      <div key="difference" class="code difference" role={REGION} tabindex={0} aria-label="On disk, and here">
        {onDisk.difference.map(line => (
          <div class={line.mark === '-' ? 'theirs' : line.mark === '+' ? 'mine' : line.mark === '…' ? 'left-out' : ''}>
            <b>{line.mark}</b>
            <ChangedWords text={line.text} pieces={line.pieces} />
          </div>
        ))}
      </div>
    ) : (
      <div key="editing" class={`code editing ${look}` + (blame ? ' annotated' : '')} onContextMenu={menu}>
        {blame ? <BlameColumn blame={blame} /> : null}
        <section class="typing">
          <section class="lines" aria-hidden="true" dangerouslySetInnerHTML={{ __html: lines }} />
          {marks.length ? (
            <section class="marks" aria-hidden="true">
              {marks.map(mark => (
                <i class={mark.look} style={`top:${mark.line - 1}lh;left:calc(58px + ${mark.from}ch)`}>
                  {' '.repeat(mark.length)}
                </i>
              ))}
            </section>
          ) : null}
          <textarea
            class="typed"
            aria-label="Text"
            spellcheck={false}
            autocomplete="off"
            wrap="off"
            value={text}
            onInput={event => {
              type(event.currentTarget.value);
            }}
            onKeyDown={press}
            onBlur={leave}
          />
        </section>
      </div>
    )}
  </div>
);

/* unshown says why a file has no text to show, and no lines means the text is on its way; blame is the annotations
   beside the lines, where they are asked for, and menu what a right click on the text asks */
export const Code = ({
  unshown,
  lines,
  look,
  blame,
  menu,
}: {
  unshown: string | null;
  lines: string | undefined;
  look: string;
  blame: Blame | null;
  menu: (event: MouseEvent) => void;
}): VNode => (
  <div class="tool">
    {unshown !== null ? (
      <div class="hint">{unshown}</div>
    ) : lines === undefined ? (
      <SkeletonLines />
    ) : blame ? (
      <div
        key="annotated"
        class={`code annotated ${look}`}
        role={REGION}
        aria-label="Text with annotations"
        tabindex={0}
        onContextMenu={menu}
      >
        <BlameColumn blame={blame} />
        <section class="lines" dangerouslySetInnerHTML={{ __html: lines }} />
      </div>
    ) : (
      <div
        key="lines"
        class={`code ${look}`}
        role={REGION}
        aria-label="Text"
        tabindex={0}
        onContextMenu={menu}
        dangerouslySetInnerHTML={{ __html: lines }}
      />
    )}
  </div>
);
