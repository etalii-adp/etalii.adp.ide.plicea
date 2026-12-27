/* What the page of SNMP Devices looks like (page.ts works out everything it draws): the devices at the left and, of the
   one that is chosen, a title that says how it answered over its tabs, each drawn by a file of its own. */
import type { VNode } from 'preact';
import { InfinitySpark, Sash, Search, Tab, TabCount, TabStrip } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Device } from '../document';
import { Browse } from './browse.tsx';
import { Configuration, Connection, History } from './configuration.tsx';
import { allow, apply, mib, set, watch } from './dialogs.tsx';
import { Interfaces, Overview } from './overview.tsx';
import { countOn, placeSaid, statusOf, viewWith } from './page/page-said';
import { EVERY, TABS, type SnmpPage, type SnmpShown } from './page';
import { useSnmp } from './page/use-snmp';
import { Act, Line } from './parts.tsx';

const DeviceRow = ({ p, device }: { p: SnmpPage; device: Device }): VNode => {
  const status = statusOf(p, device);
  return (
    <button
      type="button"
      class={'snmp-row' + (device.id === p.device?.id ? ' on' : '')}
      aria-pressed={device.id === p.device?.id}
      title={status.title}
      onClick={() => {
        p.pick(device.id);
      }}
      onContextMenu={event => {
        p.menu(event, device.id);
      }}
    >
      <span class={'snmp-dot snmp-dot-' + status.is} role="img" aria-label={status.title}></span>
      <span class="snmp-named">
        <span class="snmp-name">{device.name}</span>
        <span class="snmp-place">{placeSaid(device)}</span>
      </span>
      {device.writes ? null : (
        <span class="snmp-mark c-muted" title="Its settings may not be changed from here">
          {ico('lock')}
        </span>
      )}
    </button>
  );
};
const List = ({ p }: { p: SnmpPage }): VNode => (
  <section class="snmp-list" aria-label="Devices">
    <div class="snmp-tools">
      <Search value={p.find} find={p.setFind} label="Search the devices" />
      <Act icon="plus" says="Add Device" off={p.locked} act={p.add} />
    </div>
    <div class="snmp-rows">
      {p.devices.map(device => (
        <DeviceRow key={device.id} p={p} device={device} />
      ))}
      {p.devices.length ? null : (
        <p class="snmp-none">{p.find ? 'No device has that in its name or address.' : 'No devices yet.'}</p>
      )}
    </div>
  </section>
);

const everySaid = (seconds: number): string => (seconds ? `Every ${seconds} s` : 'When asked');
const Title = ({ p, device }: { p: SnmpPage; device: Device }): VNode => {
  const status = statusOf(p, device);
  return (
    <header class="snmp-title">
      <div class="snmp-title-name">
        <Line
          value={device.name}
          commit={name => {
            p.setDevice({ name });
          }}
          label="Name of the device"
          locked={p.locked}
        />
      </div>
      <p class="snmp-status" role="status">
        {p.live.asking ? (
          <InfinitySpark size={16} />
        ) : (
          <span class={'snmp-dot snmp-dot-' + status.is} aria-hidden="true"></span>
        )}
        <span class="snmp-said">{status.said}</span>
      </p>
      <select
        class="in"
        aria-label="How often the device is asked"
        title="How often the device is asked while it shows"
        value={p.every}
        disabled={!p.live.reaches}
        onChange={event => {
          p.setEvery(Number(event.currentTarget.value));
        }}
      >
        {EVERY.map(one => (
          <option key={one} value={one}>
            {everySaid(one)}
          </option>
        ))}
      </select>
      <Act icon="reload" says="Ask Again" off={!p.live.reaches || p.live.asking} act={p.live.refresh} />
      <Act
        icon="download"
        says="Keep These Values in the Document"
        off={p.locked || !p.live.known.when}
        act={p.keepValues}
      />
    </header>
  );
};
const Shown = ({ p, device }: { p: SnmpPage; device: Device }): VNode => {
  switch (p.tab) {
    case 'Overview':
      return <Overview p={p} device={device} />;
    case 'Interfaces':
      return <Interfaces p={p} />;
    case 'Browse':
      return <Browse p={p} />;
    case 'Configuration':
      return <Configuration p={p} />;
    case 'History':
      return <History p={p} />;
    case 'Connection':
      return <Connection p={p} device={device} />;
  }
};
const DevicePane = ({ p, device }: { p: SnmpPage; device: Device }): VNode => (
  <section class="snmp-device" aria-label={device.name}>
    <Title p={p} device={device} />
    <TabStrip label="What of the device shows">
      {TABS.map(tab => {
        const count = countOn(p, tab);
        return (
          <Tab
            key={tab}
            on={tab === p.tab}
            choose={() => {
              p.chooseTab(tab);
            }}
          >
            {tab}
            {count ? <TabCount count={count} /> : null}
          </Tab>
        );
      })}
    </TabStrip>
    <div class="snmp-shown" key={device.id + p.tab}>
      <Shown p={p} device={device} />
    </div>
  </section>
);

const dialogs = { apply, allow, set, watch, mib };
/** The page of SNMP Devices. */
export const SnmpDevices = (shown: SnmpShown): VNode => {
  const p = useSnmp(shown, dialogs);
  return (
    <div class="tool snmp" style={p.sized}>
      <List p={p} />
      <Sash id="snmp-sash-list" grab={p.resizeList} />
      {p.device ? (
        <DevicePane p={p} device={p.device} />
      ) : (
        <div class="hint">
          <p>No devices yet. Add a switch, a router, a printer or anything else that answers SNMP.</p>
          <button type="button" class="btn pri" disabled={p.locked} onClick={p.add}>
            Add Device
          </button>
        </div>
      )}
    </div>
  );
};
export const view = viewWith(SnmpDevices);
