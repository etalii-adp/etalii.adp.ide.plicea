import type { SurfaceFinding } from '../../../format/model';

export interface FindingListProps {
  findings: readonly SurfaceFinding[];
  /** Selects the node a finding stands at. */
  onSelect?: (id: string) => void;
}

export const SEVERITY_ICONS: Readonly<Record<SurfaceFinding['severity'], string>> = {
  error: 'mdi-alert-circle-outline',
  warning: 'mdi-alert-outline',
  info: 'mdi-information-outline',
};
