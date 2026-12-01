// One outage on the map: a marker that says how many homes it affects, and can be chosen.
import type { Outage } from './types';

interface OutageMarkerProps {
  outage: Outage;
  at: [x: number, y: number];
  chosen: boolean;
  onChoose: (outage: Outage) => void;
}

// a marker grows with the homes it affects, between 5 and 12
const radiusOf = (homes: number): number => Math.min(12, 5 + Math.sqrt(homes) / 4);

export function OutageMarker({ outage, at: [x, y], chosen, onChoose }: OutageMarkerProps) {
  const label = outage.area + ': ' + outage.homesAffected + ' homes, ' + outage.status;
  return (
    <g className={'outage-marker is-' + outage.kind + (chosen ? ' is-chosen' : '')} transform={'translate(' + x + ' ' + y + ')'}
      role="button" tabIndex={0} aria-label={label} aria-pressed={chosen}
      onClick={() => onChoose(outage)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onChoose(outage); }}>
      <circle r={radiusOf(outage.homesAffected)} />
      <title>{label}</title>
    </g>
  );
}
