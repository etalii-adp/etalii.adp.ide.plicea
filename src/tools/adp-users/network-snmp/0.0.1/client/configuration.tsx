/* The configuration of a device beside what it is now, with what Apply would change; what was changed on it, which can
   be undone and redone there; and how it is reached. */
import type { VNode } from 'preact';
import { InfinitySpark } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { AUTHS, isThree, PRIVACIES, VERSIONS, type Device } from '../document';
import type { Change, Compared } from '../model/changes';
import type { Secret } from '../service/calls/kept';
import { rowsOf, timeSaid, type Row } from './configuration';
import type { SnmpPage } from './page';
import { Act, Choose, Line, Want } from './parts.tsx';

const Standing = ({
  standing,
  why,
}: {
  standing: Compared['standing'] | undefined;
  why?: string | undefined;
}): VNode => {
  switch (standing) {
    case 'same':
      return <span class="c-green">{ico('check')} as it should be</span>;
    case 'differs':
      return <span class="c-yellow">{ico('warning')} differs</span>;
    case 'left':
      return <span class="c-yellow">{ico('undo')} left by a setting that is gone</span>;
    case 'unknown':
    case undefined:
      return (
        <span class="c-muted" title={why}>
          {ico('help')} not known
        </span>
      );
  }
};
const SettingRow = ({ p, row }: { p: SnmpPage; row: Row }): VNode => (
  <tr>
    <td title={row.oid}>{row.called}</td>
    <td class="snmp-value">{row.now ?? '–'}</td>
    <td>
      {row.setting ? <Want p={p} oid={row.oid} label={`What ${row.called} should be`} alone={false} /> : row.wanted}
    </td>
    <td class="snmp-standing">
      <Standing standing={row.standing} why={row.why} />
    </td>
    <td class="snmp-value">{row.setting?.note ?? ''}</td>
    <td class="snmp-does">
      {row.left ? (
        <button
          type="button"
          class="btn"
          title="Leave the device as it is, and say no more of this"
          onClick={() => {
            if (row.left) {
              p.letGo(row.left);
            }
          }}
        >
          Leave It
        </button>
      ) : null}
    </td>
  </tr>
);
export const Configuration = ({ p }: { p: SnmpPage }): VNode => {
  const rows = rowsOf(p);
  const count = p.waiting.length;
  return (
    <div class="snmp-page">
      <div class="snmp-acts">
        <button
          type="button"
          class="btn pri"
          disabled={!p.canApply || !count || p.applying || p.locked}
          title={p.canApply ? undefined : 'A device is changed from Plicea on your own computer or server'}
          onClick={p.apply}
        >
          {p.applying ? <InfinitySpark size={16} /> : null} Apply{count ? ` ${count}` : ''}
        </button>
        <button
          type="button"
          class="btn"
          disabled={p.locked}
          onClick={() => {
            p.dialogs.set(p, undefined);
          }}
        >
          Add Setting
        </button>
        <span class="c-muted">
          {count
            ? 'Nothing is changed on the device until you apply it.'
            : rows.length
              ? 'The device is as it should be, as far as is known.'
              : ''}
        </span>
      </div>
      {rows.length ? (
        <div class="snmp-table-room">
          <table class="snmp-table">
            <thead>
              <tr>
                <th>Object</th>
                <th>On the device</th>
                <th>Should be</th>
                <th>State</th>
                <th>Why</th>
                <th aria-label="What can be done"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <SettingRow key={row.oid} p={p} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p class="snmp-none">
          What the device should be set to stands here. Change a name, an interface or any object that can be changed,
          or add a setting: Undo takes it back, and Apply makes the device so.
        </p>
      )}
    </div>
  );
};

const ChangeRow = ({ p, change }: { p: SnmpPage; change: Change }): VNode => (
  <tr>
    <td>{timeSaid(change.when)}</td>
    <td title={change.oid}>{p.called(change.oid)}</td>
    <td class="snmp-value">{p.saidOf(change.oid, change.before)}</td>
    <td class="snmp-value">{p.saidOf(change.oid, change.after)}</td>
    <td>{change.state === 'made' ? 'made' : <span class="c-muted">undone</span>}</td>
    <td class="snmp-does">
      <button
        type="button"
        class="btn"
        disabled={!p.canApply || p.turning !== undefined}
        onClick={() => {
          p.turn(change);
        }}
      >
        {p.turning === change.id ? <InfinitySpark size={16} /> : ico(change.state === 'made' ? 'undo' : 'redo')}
        {change.state === 'made' ? 'Undo' : 'Redo'}
      </button>
    </td>
  </tr>
);
export const History = ({ p }: { p: SnmpPage }): VNode => (
  <div class="snmp-page">
    {p.changes.length ? (
      <div class="snmp-table-room">
        <table class="snmp-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Object</th>
              <th>Before</th>
              <th>After</th>
              <th>State</th>
              <th aria-label="What can be done"></th>
            </tr>
          </thead>
          <tbody>
            {p.changes.map(change => (
              <ChangeRow key={change.id} p={p} change={change} />
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p class="snmp-none">
        What you change on this device is listed here with what was there before, and can be undone and redone on the
        device.
      </p>
    )}
  </div>
);

const Field = ({ label, children, about }: { label: string; children: VNode; about?: string | undefined }): VNode => (
  <div class="snmp-field">
    <span class="snmp-label">{label}</span>
    <div class="snmp-field-in">
      {children}
      {about ? <span class="snmp-field-about">{about}</span> : null}
    </div>
  </div>
);
const SecretField = ({ p, secret, label, about }: { p: SnmpPage; secret: Secret; label: string; about?: string }) => (
  <Field label={label} about={about}>
    <div class="snmp-secret">
      <Line
        value=""
        commit={value => {
          p.setSecret(secret, value);
        }}
        label={label}
        hint={p.hasSecret(secret) ? 'It is set. Type another to change it.' : 'Not set'}
        locked={!p.canApply}
        secret
      />
      {p.hasSecret(secret) ? (
        <Act
          icon="trash"
          says={`Forget ${label}`}
          act={() => {
            p.setSecret(secret, '');
          }}
        />
      ) : null}
    </div>
  </Field>
);
const VERSION_NAMES = { '1': 'SNMPv1', '2c': 'SNMPv2c', '3': 'SNMPv3' } as const;
const NONE = { value: '', label: 'None' } as const;
const MINE = 'Only yours: it stays with this Plicea and is never in the document.';

export const Connection = ({ p, device }: { p: SnmpPage; device: Device }): VNode => (
  <div class="snmp-page snmp-fields">
    {p.live.reaches === false ? (
      <p class="snmp-note">
        {ico('info')} This Plicea cannot ask a device itself. Open the project in Plicea on your own computer or server
        to read and change it; here you see the values the document keeps.
      </p>
    ) : null}
    {p.live.known.error ? (
      <p class="snmp-note c-red" role="alert">
        {ico('error')} {p.live.known.error}
      </p>
    ) : null}
    <Field label="Address">
      <Line
        value={device.host ?? ''}
        commit={host => {
          p.setDevice({ host });
        }}
        label="Address"
        hint="switch.example.com or 192.0.2.1"
        locked={p.locked}
      />
    </Field>
    <Field label="Port">
      <Line
        value={String(device.port ?? 161)}
        commit={port => {
          p.setDevice({ port: Number(port) || undefined });
        }}
        label="Port"
        locked={p.locked}
        number={{ least: 1, most: 65535 }}
      />
    </Field>
    <Field label="Version">
      <Choose
        value={device.version ?? '2c'}
        among={VERSIONS.map(value => ({ value, label: VERSION_NAMES[value] }))}
        choose={version => {
          p.setDevice({ version });
        }}
        label="Version"
        locked={p.locked}
      />
    </Field>
    {isThree(device) ? (
      <>
        <Field label="User">
          <Line
            value={device.user ?? ''}
            commit={user => {
              p.setDevice({ user });
            }}
            label="User"
            locked={p.locked}
          />
        </Field>
        <Field label="Authentication">
          <Choose
            value={device.auth ?? ''}
            among={[NONE, ...AUTHS.map(value => ({ value, label: value.toUpperCase() }))]}
            choose={auth => {
              p.setDevice({ auth });
            }}
            label="Authentication"
            locked={p.locked}
          />
        </Field>
        {device.auth ? <SecretField p={p} secret="authPassword" label="Password" about={MINE} /> : null}
        {device.auth ? (
          <Field label="Encryption">
            <Choose
              value={device.privacy ?? ''}
              among={[NONE, ...PRIVACIES.map(value => ({ value, label: value.toUpperCase() }))]}
              choose={privacy => {
                p.setDevice({ privacy });
              }}
              label="Encryption"
              locked={p.locked}
            />
          </Field>
        ) : null}
        {device.auth && device.privacy ? (
          <SecretField p={p} secret="privacyPassword" label="Encryption password" about={MINE} />
        ) : null}
        <Field label="Context">
          <Line
            value={device.context ?? ''}
            commit={context => {
              p.setDevice({ context });
            }}
            label="Context"
            hint="Usually none"
            locked={p.locked}
          />
        </Field>
      </>
    ) : (
      <>
        <Field label="Community" about="Everybody who opens the document sees it. Keep one that is a secret below.">
          <Line
            value={device.community ?? 'public'}
            commit={community => {
              p.setDevice({ community });
            }}
            label="Community"
            locked={p.locked}
          />
        </Field>
        <Field label="Community for changes" about="Where it says nothing, the community above is used.">
          <Line
            value={device.writeCommunity ?? ''}
            commit={writeCommunity => {
              p.setDevice({ writeCommunity });
            }}
            label="Community for changes"
            locked={p.locked}
          />
        </Field>
        <SecretField p={p} secret="community" label="Secret community" about={MINE} />
        <SecretField p={p} secret="writeCommunity" label="Secret community for changes" about={MINE} />
      </>
    )}
    <Field label="Waits for an answer">
      <Line
        value={String(device.timeout ?? 3)}
        commit={timeout => {
          p.setDevice({ timeout: Number(timeout) || undefined });
        }}
        label="Seconds an answer is waited for"
        locked={p.locked}
        number={{ least: 1, most: 60 }}
      />
    </Field>
    <Field label="What it is for">
      <Line
        value={device.description ?? ''}
        commit={description => {
          p.setDevice({ description });
        }}
        label="What the device is for"
        locked={p.locked}
      />
    </Field>
    <Field label="Changes" about="Whether Apply and the agent may change this device.">
      <label class="snmp-check">
        <input
          type="checkbox"
          checked={device.writes === true}
          disabled={p.locked}
          onChange={event => {
            if (event.currentTarget.checked) {
              event.currentTarget.checked = false;
              p.dialogs.allow(p, device, () => {
                p.setDevice({ writes: true });
              });
            } else {
              p.setDevice({ writes: false });
            }
          }}
        />
        Allow changes to this device
      </label>
    </Field>
  </div>
);
