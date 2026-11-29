/* What the Markdown of a note looks like: a line per line of the text, in from the left as far as it is indented, with a bullet, a number or a checkbox before it where it has one. */
import type { VNode } from 'preact';
import type { Line, Span } from './markdown';

const Text = ({ span: s }: { span: Span }): VNode => {
  let text: VNode | string = s.text;
  if (s.code) text = <code>{text}</code>;
  if (s.strike) text = <s>{text}</s>;
  if (s.underline) text = <u>{text}</u>;
  if (s.italic) text = <em>{text}</em>;
  if (s.bold) text = <strong>{text}</strong>;
  return <>{text}</>;
};

/* tick gets the place of a checkbox among the checkboxes of the text and whether it is ticked now; without it the checkboxes only show */
export const Markdown = ({
  lines,
  tick,
}: {
  lines: readonly Line[];
  tick?: (box: number, checked: boolean) => void;
}): VNode => (
  <>
    {lines.map(l => {
      if (l.kind === 'blank') return <div class="md-gap"></div>;
      const text = l.spans.map(s => <Text span={s} />);
      const inn = `--in:${l.indent}`;
      if (l.kind === 'check')
        return (
          <label class={'md-l md-check' + (l.checked ? ' done' : '')} style={inn}>
            <input
              type="checkbox"
              checked={l.checked}
              disabled={!tick}
              onChange={e => tick?.(l.box, e.currentTarget.checked)}
            />
            <span>{text}</span>
          </label>
        );
      if (l.kind === 'bullet')
        return (
          <div class="md-l md-item" style={inn}>
            <span class="md-m" aria-hidden="true">
              •
            </span>
            <span>{text}</span>
          </div>
        );
      if (l.kind === 'number')
        return (
          <div class="md-l md-item" style={inn}>
            <span class="md-m">{l.number}</span>
            <span>{text}</span>
          </div>
        );
      if (l.kind === 'heading')
        return (
          <div class={`md-l md-h md-h${l.level}`} style={inn} role="heading" aria-level={l.level + 2}>
            {text}
          </div>
        );
      return (
        <div class="md-l" style={inn}>
          {text}
        </div>
      );
    })}
  </>
);
