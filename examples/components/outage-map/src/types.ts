// What the map shows, as the source gives it.
export interface Position {
  longitude: number;
  latitude: number;
}

export type OutageStatus = 'Reported' | 'Fault located' | 'Crew on site' | 'Planned work';

export interface Outage {
  id: string;
  area: string;
  /** An outage is the power being off; planned is work that was announced. */
  kind: 'outage' | 'planned';
  status: OutageStatus;
  homesAffected: number;
  since: string;
  expectedBack?: string;
  position: Position;
}

export interface Region {
  name: string;
  outline: Position[];
}
