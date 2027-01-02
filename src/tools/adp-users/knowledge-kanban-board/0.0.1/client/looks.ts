/* Which swimlanes of a board are folded: kept in the browser of the person who looks, and never in the file. */
import { useState } from 'preact/hooks';
import type { ToolHost } from '../../../../../core/client/portal/tool/kit';

const kept = (item: string): string => `kanban-folded-${item}`;
/* what stands for the row of what is in no swimlane */
export const NO_LANE = '';

export interface Folded {
  readonly has: (lane: string) => boolean;
  readonly fold: (lane: string, folded: boolean) => void;
}
/** The swimlanes of a board that are folded, as they were left. */
export function useFolded({ shell }: ToolHost, item: string): Folded {
  const [lanes, set] = useState<readonly string[]>(() => {
    const was = shell.looked(kept(item));
    return Array.isArray(was) ? was.filter(one => typeof one === 'string') : [];
  });
  return {
    has: lane => lanes.includes(lane),
    fold: (lane, folded) => {
      const next = [...lanes.filter(one => one !== lane), ...(folded ? [lane] : [])];
      set(next);
      shell.look(kept(item), next.length ? next : null);
    },
  };
}
