/* What the check of a component's types came to, in the few words that stand at the right of the breadcrumbs over its
   canvas (etalii.adp spec 124, FR-002). */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ItemChecked, ToolHost } from '../../../../../core/client/common/tool/kit';
import { kind } from '../tool';

export interface Said {
  readonly words: string;
  readonly icon: string;
  readonly colour: string;
  readonly title: string;
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** The words for a check; none where there is nothing to say, as of a component without a TypeScript file. */
export function saidOf(checked: ItemChecked | undefined): Said | undefined {
  if (!checked) {
    return undefined;
  }
  const { state, errors, warnings, by } = checked;
  if (state === 'off') {
    return { words: 'Types not checked', icon: 'info', colour: 'muted', title: 'Switched off. Open the settings' };
  }
  if (state === 'waiting' || state === 'checking') {
    return { words: 'Checking types', icon: 'clock', colour: 'muted', title: 'The compiler is at work' };
  }
  if (state === 'failed') {
    return {
      words: 'Types could not be checked',
      icon: 'warning',
      colour: 'yellow',
      title: 'The Problems say why. Open the Problems',
    };
  }
  if (!by) {
    return undefined;
  }
  const found = [
    ...(errors ? [counted(errors, 'error')] : []),
    ...(warnings ? [counted(warnings, 'warning')] : []),
  ].join(', ');
  return {
    words: `${found || 'No errors'} · ${by}`,
    icon: errors ? 'error' : warnings ? 'warning' : 'check',
    colour: errors ? 'red' : warnings ? 'yellow' : 'green',
    title: 'Open the Problems',
  };
}

/** What the state of the check shows, and what choosing it does. */
export function useTypesChecked(item: Item, host: ToolHost): { said: Said | undefined; choose: () => void } {
  const [checked, set] = useState(() => host.problems.checked(item));
  useEffect(
    () =>
      host.problems.onChecked(() => {
        set(host.problems.checked(item));
      }),
    [item, host],
  );
  return {
    said: saidOf(checked),
    choose: () => {
      if (checked?.state === 'off') {
        host.settings.open(kind.label);
      } else {
        host.problems.show();
      }
    },
  };
}
