/* What the list of run configurations works out, apart from runs.ts, which draws it. */
import { useState } from 'preact/hooks';
import type { RunConfiguration } from '../../tool/kit';

/** Whether the list shows every configuration, and the headings those are under. */
export function useRunsMenu(all: readonly RunConfiguration[]): { open: boolean; groups: string[]; toggle: () => void } {
  const [open, setOpen] = useState(false);
  return {
    open,
    groups: [...new Set(all.map(one => one.group))],
    toggle: () => {
      setOpen(was => !was);
    },
  };
}
