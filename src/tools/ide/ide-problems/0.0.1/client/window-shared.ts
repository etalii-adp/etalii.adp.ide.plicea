/* What window.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Severity } from '../../../../../core/client/common/tool/kit';

export const severities: readonly Severity[] = ['error', 'warning', 'info'];

/* icon and colour of each severity */
export const look: Record<Severity, [icon: string, colour: string]> = {
  error: ['error', 'red'],
  warning: ['warning', 'yellow'],
  info: ['info', 'blue'],
};
