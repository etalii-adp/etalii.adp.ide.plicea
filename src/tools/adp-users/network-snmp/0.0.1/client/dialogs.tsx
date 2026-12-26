/* The dialogs of SNMP Devices: what Apply will change, before it does; allowing changes to a device; setting an object;
   how something that is watched shows; and reading a MIB file. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { $ } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { WATCH_FORMS, type Device, type Watch } from '../document';
import type { Compared } from '../model/changes';
import { settingType } from '../model/mib';
import { isUnder } from '../model/oid';
import { PORT } from '../model/ports';
import { namesOf } from '../model/values';
import type { SnmpPage } from './page';

const DOWN = '2';
const Applied = ({ p, rows }: { p: SnmpPage; rows: readonly Compared[] }): VNode => (
  <>
    <div class="sn-table-room sn-dialog-room">
      <table class="sn-table">
        <thead>
          <tr>
            <th>Object</th>
            <th>Now</th>
            <th>Then</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(one => (
            <tr key={one.oid}>
              <td title={one.oid}>{one.called}</td>
              <td class="sn-value">{one.now ? p.saidOf(one.oid, one.now) || 'empty' : 'not there'}</td>
              <td class="sn-value">
                <b>{p.saidOf(one.oid, one.wanted) || 'empty'}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {rows.some(one => isUnder(one.oid, PORT.admin) && one.wanted.value === DOWN) ? (
      <p class="sn-note c-yellow">
        {ico('warning')} An interface is switched off. If the device is reached through it, it cannot be switched on
        again from here.
      </p>
    ) : null}
    <p class="dlg-hint">What was there before is kept under History, where each change can be undone.</p>
  </>
);
/** Asks whether the device is to be changed, with what it is now and what it will be. */
export const apply = (p: SnmpPage, rows: readonly Compared[], done: () => void): void => {
  p.shown.host.shell.dialog(
    `Change ${p.device?.name ?? 'the Device'}`,
    <Applied p={p} rows={rows} />,
    'Apply',
    done,
    'Cancel',
    undefined,
    { wide: true },
  );
};
/** Asks whether a device may be changed at all. */
export const allow = (p: SnmpPage, device: Device, done: () => void): void => {
  p.shown.host.shell.dialog(
    'Allow Changes',
    <p>
      Allow {device.name} to be changed from this document? Apply asks each time before it changes the device. The agent
      may change it too, as far as your settings let it.
    </p>,
    'Allow',
    done,
  );
};

const SetForm = ({ p, oid }: { p: SnmpPage; oid: string | undefined }): VNode => {
  const [name, setName] = useState(oid ? p.called(oid) : '');
  const known = p.objectNamed(name);
  const setting = known.oid ? p.settingOf(known.oid) : undefined;
  const now = known.oid ? p.values.get(known.oid) : undefined;
  const names = namesOf(known.object);
  const value = setting?.value ?? now?.value ?? '';
  return (
    <>
      <label for="sn-set-object">Object</label>
      <input
        class="in"
        id="sn-set-object"
        list="sn-set-objects"
        autocomplete="off"
        spellcheck={false}
        placeholder="sysContact, ifAlias.3 or 1.3.6.1.2.1.1.4.0"
        value={name}
        disabled={!!oid}
        onInput={event => {
          setName(event.currentTarget.value);
        }}
      />
      <datalist id="sn-set-objects">
        {p.settable.map(one => (
          <option key={one} value={one} />
        ))}
      </datalist>
      <span class={known.wrong && name ? 'dlg-no' : 'dlg-hint'}>
        {known.wrong && name ? known.wrong : (known.object?.about ?? 'Its name with its row, or its number.')}
      </span>
      <label for="sn-set-value">Should be</label>
      {names.size && settingType(known.object) === 'integer' ? (
        <select class="in" id="sn-set-value" key={known.oid} defaultValue={value}>
          {[...names].map(([number, called]) => (
            <option key={number} value={number} selected={number === value}>
              {called}
            </option>
          ))}
        </select>
      ) : (
        <input
          class="in"
          id="sn-set-value"
          key={known.oid}
          autocomplete="off"
          spellcheck={false}
          defaultValue={value}
        />
      )}
      {now && now.type !== 'none' ? <span class="dlg-hint">Now {p.saidOf(now.oid, now) || 'empty'}</span> : null}
      <label for="sn-set-note">Why</label>
      <input class="in" id="sn-set-note" autocomplete="off" defaultValue={setting?.note ?? ''} />
    </>
  );
};
/** Asks what an object should be; which one too, where none is given. */
export const set = (p: SnmpPage, oid: string | undefined): void => {
  p.shown.host.shell.dialog(oid ? 'Set Value' : 'Add Setting', <SetForm p={p} oid={oid} />, 'Set', form => {
    const wrong = p.set(
      oid ?? $<HTMLInputElement>('#sn-set-object', form).value,
      $<HTMLInputElement | HTMLSelectElement>('#sn-set-value', form).value,
      { note: $<HTMLInputElement>('#sn-set-note', form).value },
    );
    if (wrong) {
      p.failed(wrong);
    }
  });
};

const FORMS = {
  value: 'The value',
  line: 'A line over time',
  gauge: 'A bar between two ends',
  rate: 'How fast it rises',
} as const;
const WatchForm = ({ p, watch: one }: { p: SnmpPage; watch: Watch }): VNode => {
  const [as, setAs] = useState(one.as ?? 'value');
  return (
    <>
      <label for="sn-watch-name">Name</label>
      <input class="in" id="sn-watch-name" placeholder={p.called(one.oid)} defaultValue={one.name ?? ''} />
      <label for="sn-watch-as">Shows</label>
      <select
        class="in"
        id="sn-watch-as"
        value={as}
        onChange={event => {
          setAs(event.currentTarget.value as (typeof WATCH_FORMS)[number]);
        }}
      >
        {WATCH_FORMS.map(form => (
          <option key={form} value={form}>
            {FORMS[form]}
          </option>
        ))}
      </select>
      {as === 'gauge' ? (
        <>
          <label for="sn-watch-least">From</label>
          <input class="in" id="sn-watch-least" type="number" step="any" defaultValue={String(one.least ?? '')} />
          <label for="sn-watch-most">To</label>
          <input class="in" id="sn-watch-most" type="number" step="any" defaultValue={String(one.most ?? '')} />
        </>
      ) : null}
      <label for="sn-watch-unit">Unit</label>
      <input class="in" id="sn-watch-unit" defaultValue={one.unit ?? ''} />
    </>
  );
};
const numberIn = (field: HTMLInputElement | undefined): number | undefined =>
  field?.value.trim() ? Number(field.value) : undefined;
/** Asks how something that is watched shows. */
export const watch = (p: SnmpPage, one: Watch): void => {
  p.shown.host.shell.dialog('Change How It Shows', <WatchForm p={p} watch={one} />, 'Save', form => {
    const as = $<HTMLSelectElement>('#sn-watch-as', form).value as Watch['as'];
    p.setWatch(one.id, {
      name: $<HTMLInputElement>('#sn-watch-name', form).value.trim() || undefined,
      unit: $<HTMLInputElement>('#sn-watch-unit', form).value.trim() || undefined,
      as,
      least: as === 'gauge' ? numberIn($<HTMLInputElement>('#sn-watch-least', form)) : undefined,
      most: as === 'gauge' ? numberIn($<HTMLInputElement>('#sn-watch-most', form)) : undefined,
    });
  });
};

const MibForm = ({ p }: { p: SnmpPage }): VNode => {
  const [text, setText] = useState('');
  return (
    <>
      <p class="dlg-hint">
        The MIB file of a device's maker names the objects only that maker has. It is read here; its objects are kept in
        the document, with their names, types and descriptions.
      </p>
      <input
        type="file"
        aria-label="MIB file"
        accept=".mib,.my,.txt"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          if (file) {
            file.text().then(setText, p.failed);
          }
        }}
      />
      <label for="sn-mib">Or its text</label>
      <textarea
        class="in sn-mib"
        id="sn-mib"
        spellcheck={false}
        placeholder="EXAMPLE-MIB DEFINITIONS ::= BEGIN"
        value={text}
        onInput={event => {
          setText(event.currentTarget.value);
        }}
      />
      {p.modules.length ? <span class="dlg-hint">Read before: {p.modules.join(', ')}.</span> : null}
    </>
  );
};
/** Asks for a MIB file, and keeps its objects. */
export const mib = (p: SnmpPage): void => {
  p.shown.host.shell.dialog(
    'Import MIB File',
    <MibForm p={p} />,
    'Import',
    form => {
      try {
        p.shown.host.shell.toast(p.importMib($<HTMLTextAreaElement>('#sn-mib', form).value));
      } catch (error) {
        p.failed(error);
      }
    },
    'Cancel',
    undefined,
    { wide: true },
  );
};
