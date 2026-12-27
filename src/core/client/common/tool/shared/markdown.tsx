/* What the Markdown of a note looks like: a line per line of the text, in from the left as far as it is indented, with
   a bullet, a number or a checkbox before it where it has one. */
import type { VNode } from 'preact';
import type { Line, Span } from './markdown';

const Text = ({ span }: { span: Span }): VNode => {
  let text: VNode | string = span.text;
  if (span.code) {
    text = <code>{text}</code>;
  }
  if (span.strike) {
    text = <s>{text}</s>;
  }
  if (span.underline) {
    text = <u>{text}</u>;
  }
  if (span.italic) {
    text = <em>{text}</em>;
  }
  if (span.bold) {
    text = <strong>{text}</strong>;
  }
  return <>{text}</>;
};

/* tick gets the place of a checkbox among the checkboxes of the text and whether it is ticked now; without it the
   checkboxes only show */
export const Markdown = ({
  lines,
  tick,
}: {
  lines: readonly Line[];
  tick?: ((box: number, checked: boolean) => void) | undefined;
}): VNode => (
  <>
    {lines.map(line => {
      if (line.kind === 'blank') {
        return <div class="md-gap"></div>;
      }
      const text = line.spans.map(span => <Text span={span} />);
      const indent = `--in:${line.indent}`;
      if (line.kind === 'check') {
        return (
          <label class={'md-l md-check' + (line.checked ? ' done' : '')} style={indent}>
            <input
              type="checkbox"
              checked={line.checked}
              disabled={!tick}
              onChange={event => tick?.(line.box, event.currentTarget.checked)}
            />
            <span>{text}</span>
          </label>
        );
      }
      if (line.kind === 'bullet') {
        return (
          <div class="md-l md-item" style={indent}>
            <span class="md-m" aria-hidden="true">
              •
            </span>
            <span>{text}</span>
          </div>
        );
      }
      if (line.kind === 'number') {
        return (
          <div class="md-l md-item" style={indent}>
            <span class="md-m">{line.number}</span>
            <span>{text}</span>
          </div>
        );
      }
      if (line.kind === 'heading') {
        return (
          <div class={`md-l md-h md-h${line.level}`} style={indent} role="heading" aria-level={line.level + 2}>
            {text}
          </div>
        );
      }
      return (
        <div class="md-l" style={indent}>
          {text}
        </div>
      );
    })}
  </>
);
