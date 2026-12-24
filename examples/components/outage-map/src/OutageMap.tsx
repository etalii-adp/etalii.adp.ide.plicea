// The map of the open outages: the regions of the grid, and a marker for every outage.
import { useMemo, useState } from 'react';
import { OutageMarker } from './OutageMarker';
import { Notice, RegionMap } from './parts';
import { projectionOf } from './projection';
import type { Outage } from './types';
import { useOutages } from './useOutages';
import './OutageMap.css';

export interface OutageMapProps {
  /** Where the outages are read from. Without it the map shows its regions and a notice. */
  source?: string;
  /** Shows one region alone. */
  region?: string;
  /** How often the outages are read again, in seconds. */
  refreshSeconds?: number;
  /** Called when a marker is chosen. */
  onSelect?: (outage: Outage) => void;
}

const WIDTH = 600, HEIGHT = 190;

export function OutageMap({ source, region, refreshSeconds = 60, onSelect }: OutageMapProps) {
  const { outages, regions, failed } = useOutages(source, region, refreshSeconds);
  const [chosen, setChosen] = useState<string | null>(null);
  const project = useMemo(() => projectionOf(regions, WIDTH, HEIGHT), [regions]);

  const choose = (outage: Outage) => {
    setChosen(outage.id);
    onSelect?.(outage);
  };

  return (
    <figure className="outage-map" aria-label="Map of the open outages">
      <RegionMap width={WIDTH} height={HEIGHT} regions={regions} project={project}>
        {outages.map(outage => (
          <OutageMarker key={outage.id} outage={outage} at={project(outage.position)} chosen={outage.id === chosen} onChoose={choose} />
        ))}
      </RegionMap>
      {!source && <Notice tone="warning">No data binding. Bind this map to show live outages.</Notice>}
      {failed && <Notice tone="error">The outages could not be read. The map shows what it read last.</Notice>}
      <figcaption>{outages.length === 1 ? '1 open outage' : outages.length + ' open outages'}</figcaption>
    </figure>
  );
}
