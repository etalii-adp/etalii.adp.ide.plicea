import type { VNode } from 'preact';
import { type FindingListProps, SEVERITY_ICONS } from './finding-list';

/**
 * What reading the document reported, above the page: each finding at its line, and the node it stands at when it
 * names one. A finding at one bullet leaves the rest of the page as it is (SC-007).
 */
export function FindingList({ findings, onSelect }: FindingListProps): VNode | null {
  if (findings.length === 0) {
    return null;
  }

  return (
    <ul class="hs-findings" aria-label="Findings">
      {findings.map((finding, index) => (
        <li key={`${finding.code}:${finding.line}:${index}`} class={`hs-finding hs-finding-${finding.severity}`}>
          <span class={`mdi ${SEVERITY_ICONS[finding.severity]}`} aria-label={finding.severity} role="img" />
          {finding.nodeId !== '' && onSelect !== undefined ? (
            <button
              type="button"
              class="hs-finding-link"
              onClick={() => {
                onSelect(finding.nodeId);
              }}
            >
              {finding.message}
            </button>
          ) : (
            <span>{finding.message}</span>
          )}
          {finding.line > 0 && <span class="hs-finding-line">line {finding.line}</span>}
        </li>
      ))}
    </ul>
  );
}
