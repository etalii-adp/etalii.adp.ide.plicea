// What the outage map is drawn with: the regions of the grid, and a line that says something about the map.
import type { ReactNode } from 'react';
import type { Projection } from './projection';
import type { Region } from './types';

interface RegionMapProps {
  width: number;
  height: number;
  regions: Region[];
  project: Projection;
  /** What lies on the regions, such as the markers. */
  children?: ReactNode;
}

export function RegionMap({ width, height, regions, project, children }: RegionMapProps) {
  return (
    <svg viewBox={'0 0 ' + width + ' ' + height}>
      {regions.map(region => (
        <polygon key={region.name} className="outage-region" points={region.outline.map(place => project(place).join(',')).join(' ')}>
          <title>{region.name}</title>
        </polygon>
      ))}
      {children}
    </svg>
  );
}

interface NoticeProps {
  tone: 'warning' | 'error';
  children: ReactNode;
}

export function Notice({ tone, children }: NoticeProps) {
  return <p className={'outage-notice is-' + tone} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}
