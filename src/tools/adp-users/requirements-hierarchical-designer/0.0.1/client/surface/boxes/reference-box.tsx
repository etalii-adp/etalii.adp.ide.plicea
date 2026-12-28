import type { VNode } from 'preact';
import type { SurfaceNode, SurfaceReference } from '../../../format/model';
import { type ReferenceBoxProps, useReferenceText } from './reference-box';

/**
 * A reference as it stands in a description (028's User Story 6): a box with its target's number and current title, which
 * shows the target when it is selected (FR-018). One that names nothing keeps the text as written and is marked broken;
 * the finding beside the page says why.
 */
export function ReferenceBox({ written, target, onReveal }: ReferenceBoxProps): VNode {
  if (target === undefined) {
    return (
      <span
        class="hs-reference hs-reference-broken"
        role="img"
        aria-label={`${written} names nothing in this document`}
        title={`${written} names nothing in this document`}
      >
        <span class="mdi mdi-link-variant-off" aria-hidden="true" />
        {written}
      </span>
    );
  }
  // A span rather than a button: a button is laid out as one block, which a long title pushes onto a line of its own,
  // where a span flows with the text around it.
  return (
    <span
      role="button"
      tabIndex={0}
      class="hs-reference"
      title={`Show ${target.number}`}
      onClick={event => {
        event.stopPropagation();
        onReveal(target.id);
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          onReveal(target.id);
        }
      }}
      onDblClick={event => event.stopPropagation()}
    >
      <span class="hs-number">{target.number}</span> {target.title}
    </span>
  );
}

/**
 * A description with each reference in it as a box, and the text between them as it is written. The references are the
 * model's, by their offsets in the text; one that does not fit the text is left as text.
 */
export function ReferenceText(props: {
  text: string;
  references: readonly SurfaceReference[];
  nodeOf: (id: string) => SurfaceNode | undefined;
  onReveal: (targetId: string) => void;
}): VNode {
  const { nodeOf, onReveal } = props;
  const { parts } = useReferenceText(props);
  return (
    <>
      {parts.map(part =>
        typeof part === 'string' ? (
          part
        ) : (
          <ReferenceBox
            key={`${part.at}`}
            written={part.written}
            target={part.targetId === '' ? undefined : nodeOf(part.targetId)}
            onReveal={onReveal}
          />
        ),
      )}
    </>
  );
}
