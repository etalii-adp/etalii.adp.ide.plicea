import type { VNode } from 'preact';
import type { HierarchySurfaceTrailProps } from './trail';

/**
 * The trail (FR-008, R10), which goes on after the breadcrumbs of the document in their row: the levels down to the
 * selected node, or to the focused level while nothing is selected, by number and title. Each is a button that makes it
 * the page's left edge, except the one that already is; while a level is the left edge, a first step leads back to the
 * whole page. Focus is the page's own and is never sent.
 */
export function HierarchySurfaceTrail({ path, focused, onFocus }: HierarchySurfaceTrailProps): VNode {
  return (
    <>
      {focused !== '' && focused !== null && (
        <TrailStep
          text="All"
          title="Show the whole document"
          current={false}
          onFocus={() => {
            onFocus('');
          }}
        />
      )}
      {path.map(node => (
        <TrailStep
          key={node.id}
          text={`${node.number} ${node.title}`}
          title={`Focus on ${node.number} ${node.title}`}
          current={node.id === focused}
          onFocus={() => {
            onFocus(node.id);
          }}
        />
      ))}
    </>
  );
}

function TrailStep(props: { text: string; title: string; current: boolean; onFocus: () => void }) {
  const { text, title, current, onFocus } = props;
  return (
    <>
      <span class="mdi mdi-chevron-right hs-trail-separator" aria-hidden="true" />
      <button
        type="button"
        class={current ? 'hs-trail-step cur' : 'hs-trail-step'}
        aria-current={current ? 'page' : undefined}
        title={current ? text : title}
        onClick={onFocus}
      >
        {text}
      </button>
    </>
  );
}
