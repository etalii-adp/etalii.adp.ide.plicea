/* The settings of a device as the page lists them: each with what the device is now, and what a setting that is gone
   left on it. */
import type { Setting } from '../../document';
import type { Compared, Standing } from '../../format/changes';
import type { SnmpPage } from '../page';

export interface Row {
  readonly oid: string;
  readonly called: string;
  readonly setting?: Setting;
  readonly now?: string | undefined;
  readonly wanted: string;
  readonly standing?: Standing | undefined;
  readonly why?: string | undefined;
  /** what a setting that is gone left, which a person may leave as it is */
  readonly left?: Compared;
}
/** The rows of the configuration: the settings in their order, and then what is left. */
export function rowsOf(p: SnmpPage): Row[] {
  const by = new Map(p.compared.map(one => [one.oid, one]));
  const nowSaid = (oid: string, compared: Compared | undefined): string | undefined => {
    const now = compared?.now ?? p.values.get(oid);
    return now && (p.saidOf(oid, now) || 'empty');
  };
  return [
    ...p.settings.map(setting => {
      const compared = by.get(setting.oid);
      return {
        oid: setting.oid,
        called: p.called(setting.oid),
        setting,
        now: nowSaid(setting.oid, compared),
        wanted: p.saidOf(setting.oid, setting),
        standing: compared?.standing,
        why: compared?.why,
      };
    }),
    ...p.compared
      .filter(one => one.standing === 'left')
      .map(one => ({
        oid: one.oid,
        called: one.called,
        now: nowSaid(one.oid, one),
        wanted: `${p.saidOf(one.oid, one.wanted) || 'empty'}, as before`,
        standing: one.standing,
        left: one,
      })),
  ];
}
/** A time as a person reads it: the hour of today, and the day too of another. */
export function timeSaid(iso: string): string {
  const time = new Date(iso);
  return time.toDateString() === new Date().toDateString() ? time.toLocaleTimeString() : time.toLocaleString();
}

export const VERSION_NAMES = { '1': 'SNMPv1', '2c': 'SNMPv2c', '3': 'SNMPv3' } as const;

export const NONE = { value: '', label: 'None' } as const;

export const MINE = 'Only yours: it stays with this Plicea and is never in the document.';
