/* What a button of the bar runs: the entry of the menu with its label. */
import type { MenuEntry } from '../../../../../../core/client/portal/tool/kit';

/* runs the entry of a menu by its label, as the buttons of the line of the kernel do what its menu does */
export const runEntry = (entries: readonly MenuEntry[], label: string): void => {
  for (const one of entries) {
    if (one && typeof one === 'object' && 'label' in one && one.label === label && !one.disabled) {
      one.action?.();
      return;
    }
  }
};
