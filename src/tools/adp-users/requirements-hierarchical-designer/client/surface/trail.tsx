import { type HierarchySurfaceTrailProps } from './trail';

/**
 * The trail above the page (FR-008, R10), always shown: the document's title, then the levels down to the selected node,
 * or to the focused level while nothing is selected, by number and title. Each is a link that makes it the page's left
 * edge, the title the whole page, except the one that already is. Focus is the page's own and is never sent.
 */
export function HierarchySurfaceTrail({ title, path, focused, onFocus }: HierarchySurfaceTrailProps) {
  return (
    <nav class="hs-trail" aria-label="Trail">
      <TrailStep text={title === '' ? 'Document' : title} current={focused === ''} onFocus={() => onFocus('')} />
      {path.map(node => (
        <span key={node.id} class="hs-trail-step">
          <span class="mdi mdi-chevron-right hs-trail-separator" aria-hidden="true" />
          <TrailStep
            text={`${node.number} ${node.title}`}
            current={node.id === focused}
            onFocus={() => onFocus(node.id)}
          />
        </span>
      ))}
    </nav>
  );
}

function TrailStep({ text, current, onFocus }: { text: string; current: boolean; onFocus: () => void }) {
  return current ? (
    <span class="hs-trail-current" aria-current="page">
      {text}
    </span>
  ) : (
    <button type="button" class="hs-trail-link" onClick={onFocus}>
      {text}
    </button>
  );
}
