/* The dialogs of the SNMP Devices tool and what each asks before it changes a device or the document. Their forms are in
   dialogs.tsx. */
import type { SnmpPage } from './page';
import type { Compared } from '../format/changes';
import { Applied, SetForm, WatchForm, MibForm } from './dialogs.tsx';
import type { Device, Watch } from '../document';
import { $ } from '../../../../../core/client/portal/tool/kit';
import { h } from 'preact';

/** Asks whether the device is to be changed, with what it is now and what it will be. */
const apply = (p: SnmpPage, rows: readonly Compared[], done: () => void): void => {
  p.shown.host.shell.dialog(
    `Change ${p.device?.name ?? 'the Device'}`,
    h(Applied, { p, rows }),
    'Apply',
    done,
    'Cancel',
    undefined,
    { wide: true },
  );
};

/** Asks whether a device may be changed at all. */
const allow = (p: SnmpPage, device: Device, done: () => void): void => {
  p.shown.host.shell.dialog(
    'Allow Changes',
    h(
      'p',
      null,
      'Allow ',
      device.name,
      ' to be changed from this document? Apply asks each time before it changes the device. The agent may change it too, as far as your settings let it.',
    ),
    'Allow',
    done,
  );
};

/** Asks what an object should be; which one too, where none is given. */
const set = (p: SnmpPage, oid: string | undefined): void => {
  p.shown.host.shell.dialog(oid ? 'Set Value' : 'Add Setting', h(SetForm, { p, oid }), 'Set', form => {
    const wrong = p.set(
      oid ?? $<HTMLInputElement>('#snmp-set-object', form).value,
      $<HTMLInputElement | HTMLSelectElement>('#snmp-set-value', form).value,
      { note: $<HTMLInputElement>('#snmp-set-note', form).value },
    );
    if (wrong) {
      p.failed(wrong);
    }
  });
};

const numberIn = (field: HTMLInputElement): number | '' => (field.value.trim() ? Number(field.value) : '');

/** Asks how something that is watched shows. */
const watch = (p: SnmpPage, one: Watch): void => {
  p.shown.host.shell.dialog('Change How It Shows', h(WatchForm, { p, watch: one }), 'Save', form => {
    const as = $<HTMLSelectElement>('#snmp-watch-as', form).value as Watch['as'];
    p.setWatch(one.id, {
      name: $<HTMLInputElement>('#snmp-watch-name', form).value.trim(),
      unit: $<HTMLInputElement>('#snmp-watch-unit', form).value.trim(),
      as,
      least: as === 'gauge' ? numberIn($<HTMLInputElement>('#snmp-watch-least', form)) : '',
      most: as === 'gauge' ? numberIn($<HTMLInputElement>('#snmp-watch-most', form)) : '',
    });
  });
};

/** Asks for a MIB file, and keeps its objects. */
const mib = (p: SnmpPage): void => {
  p.shown.host.shell.dialog(
    'Import MIB File',
    h(MibForm, { p }),
    'Import',
    form => {
      try {
        p.shown.host.shell.toast(p.importMib($<HTMLTextAreaElement>('#snmp-mib', form).value));
      } catch (error) {
        p.failed(error);
      }
    },
    'Cancel',
    undefined,
    { wide: true },
  );
};

/** The dialogs, as the page is handed them. */
export const dialogs = { apply, allow, set, watch, mib };
