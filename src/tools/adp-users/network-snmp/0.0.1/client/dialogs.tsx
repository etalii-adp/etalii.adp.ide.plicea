/* The dialogs of SNMP devices: what Apply will change, before it does; allowing changes to a device; setting an object;
   how something that is watched shows; and reading a MIB file. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { WATCH_FORMS, type Watch } from '../document';
import type { Compared } from '../format/changes';
import { settingType } from '../format/mib';
import { isUnder } from '../format/oid';
import { PORT } from '../format/ports';
import type { SnmpPage } from './page';
import { useMibText, useSetForm, useShownAs, DOWN, FORMS } from './dialogs-shared';
export const Applied = ({ p, rows }: { p: SnmpPage; rows: readonly Compared[] }): VNode => (
  <>
    <div class="snmp-table-room snmp-dialog-room">
      <table class="snmp-table">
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
              <td class="snmp-value">{one.now ? p.saidOf(one.oid, one.now) || 'empty' : 'not there'}</td>
              <td class="snmp-value">
                <b>{p.saidOf(one.oid, one.wanted) || 'empty'}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {rows.some(one => isUnder(one.oid, PORT.admin) && one.wanted.value === DOWN) ? (
      <p class="snmp-note c-yellow">
        {ico('warning')} An interface is switched off. If the device is reached through it, it cannot be switched on
        again from here.
      </p>
    ) : null}
    <p class="dlg-hint">What was there before is kept under History, where each change can be undone.</p>
  </>
);

export const SetForm = ({ p, oid }: { p: SnmpPage; oid: string | undefined }): VNode => {
  const { name, setName, known, setting, now, names, value } = useSetForm(p, oid);
  return (
    <>
      <label htmlFor="snmp-set-object">Object</label>
      <input
        class="in"
        id="snmp-set-object"
        list="snmp-set-objects"
        autocomplete="off"
        spellcheck={false}
        placeholder="sysContact, ifAlias.3 or 1.3.6.1.2.1.1.4.0"
        value={name}
        disabled={!!oid}
        onInput={event => {
          setName(event.currentTarget.value);
        }}
      />
      <datalist id="snmp-set-objects">
        {p.settable.map(one => (
          <option key={one} value={one} />
        ))}
      </datalist>
      <span class={known.wrong && name ? 'dlg-no' : 'dlg-hint'}>
        {known.wrong && name ? known.wrong : (known.object?.about ?? 'Its name with its row, or its number.')}
      </span>
      <label htmlFor="snmp-set-value">Should be</label>
      {names.size && settingType(known.object) === 'integer' ? (
        <Dropdown id="snmp-set-value" key={known.oid} defaultValue={value}>
          {[...names].map(([number, called]) => (
            <option key={number} value={number} selected={number === value}>
              {called}
            </option>
          ))}
        </Dropdown>
      ) : (
        <input
          class="in"
          id="snmp-set-value"
          key={known.oid}
          autocomplete="off"
          spellcheck={false}
          defaultValue={value}
        />
      )}
      {now && now.type !== 'none' ? <span class="dlg-hint">Now {p.saidOf(now.oid, now) || 'empty'}</span> : null}
      <label htmlFor="snmp-set-note">Why</label>
      <input class="in" id="snmp-set-note" autocomplete="off" defaultValue={setting?.note ?? ''} />
    </>
  );
};
export const WatchForm = ({ p, watch: one }: { p: SnmpPage; watch: Watch }): VNode => {
  const [as, setAs] = useShownAs(one);
  return (
    <>
      <label htmlFor="snmp-watch-name">Name</label>
      <input class="in" id="snmp-watch-name" placeholder={p.called(one.oid)} defaultValue={one.name ?? ''} />
      <label htmlFor="snmp-watch-as">Shows</label>
      <Dropdown
        id="snmp-watch-as"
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
      </Dropdown>
      {as === 'gauge' ? (
        <>
          <label htmlFor="snmp-watch-least">From</label>
          <input class="in" id="snmp-watch-least" type="number" step="any" defaultValue={String(one.least ?? '')} />
          <label htmlFor="snmp-watch-most">To</label>
          <input class="in" id="snmp-watch-most" type="number" step="any" defaultValue={String(one.most ?? '')} />
        </>
      ) : null}
      <label htmlFor="snmp-watch-unit">Unit</label>
      <input class="in" id="snmp-watch-unit" defaultValue={one.unit ?? ''} />
    </>
  );
};

export const MibForm = ({ p }: { p: SnmpPage }): VNode => {
  const [text, setText] = useMibText();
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
      <label htmlFor="snmp-mib">Or its text</label>
      <textarea
        class="in snmp-mib"
        id="snmp-mib"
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
