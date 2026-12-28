/* What the page says of a device and on its tabs, and the menu of its view. */
import { type Device, type SnmpDocument, addressOf, emptyDocument } from '../../document';
import type { SnmpPage, SnmpShown, TabName } from '../page';
import { type VNode, h } from 'preact';
import { type Tool, toolBy } from '../../../../../../core/client/portal/tool/kit';

/** A device in a few words, as the list has it under its name. */
export const placeSaid = (device: Device): string =>
  device.host ? (device.port && device.port !== 161 ? addressOf(device) : device.host) : 'no address yet';

export interface Status {
  readonly is: 'up' | 'down' | 'kept' | 'none';
  readonly said: string;
  readonly title: string;
}
/** How a device answered the last time, in words. */
export function statusOf(p: SnmpPage, device: Device): Status {
  const known = p.live.of(device.id);
  const kept = p.doc.recorded?.find(one => one.device === device.id);
  const of = (is: Status['is'], text: string): Status => ({ is, said: text, title: `${device.name}: ${text}` });
  if (known?.error) {
    return of('down', known.error);
  }
  if (known?.when) {
    return of('up', `Answered at ${new Date(known.when).toLocaleTimeString()} in ${known.took ?? 0} ms`);
  }
  if (kept) {
    return of('kept', `Values kept on ${new Date(kept.when).toLocaleString()}`);
  }
  return of('none', device.host ? 'Not asked yet' : 'No address yet');
}
/** How many a tab holds, where that says something. */
export function countOn(p: SnmpPage, tab: TabName): number {
  switch (tab) {
    case 'Interfaces':
      return p.ports.length;
    case 'Configuration':
      return p.waiting.length;
    case 'History':
      return p.changes.length;
    case 'Overview':
    case 'Browse':
    case 'Connection':
      return 0;
  }
}

/** The tool, drawn with the page of its template (page.tsx), which hands it in. */
export const viewWith = (Page: (props: SnmpShown) => VNode): Tool =>
  toolBy(host =>
    host.shell.editor<SnmpDocument>({
      View: given => h(Page, given) as VNode,
      sheet: () => null,
      empty: emptyDocument,
      onto: 'the devices',
    }),
  );
