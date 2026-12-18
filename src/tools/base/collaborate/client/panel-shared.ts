/* What panel.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Link } from '../../../ide/ide-collaboration/client/public';

/* what a time a link can be used for is called */
export const timeName = (minutes: number): string =>
  minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours`;

export const ACCESS_NAMES = { edit: 'Can edit', look: 'Can look' } as const;

/* the time a link can be used until, as a person reads it */
export const untilName = (link: Link, now: number): string =>
  link.ended || link.until <= now
    ? 'Can no longer be used to join'
    : `Can be used to join until ${new Date(link.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

/* what the host does in a collaboration that runs (FR-023, FR-030 to FR-033) */
export interface HostControls {
  copy(address: string): void;
  setAccess(id: string, access: 'edit' | 'look'): void;
  disconnect(id: string): void;
  endLink(code: string): void;
  addLink(access: 'edit' | 'look', minutes: number): void;
}
