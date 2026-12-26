/* The overview of a device and its interfaces: what it says of itself, its front with a lamp for every socket, what is
   watched of it, and each interface with how fast it receives and sends. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Device } from '../document';
import { PORT, type Port } from '../model/ports';
import { Chart } from './chart.tsx';
import { bits, FACTS, frontOf, lampSaid, lampsOf, lastSaid, NAMES, tileOf, trafficIn, type Tile } from './overview';
import type { SnmpPage } from './page';
import { Want } from './parts.tsx';

const Lamp = ({ port }: { port: Pick<Port, 'lamp'> }): VNode => (
  <span class={'snmp-lamp snmp-lamp-' + port.lamp} aria-hidden="true"></span>
);
/* the front of the device: a socket for each interface, which opens it */
const Front = ({ p }: { p: SnmpPage }): VNode => {
  const { sockets, inTwo } = frontOf(p.ports);
  return (
    <div class="snmp-front">
      <div class={'snmp-sockets' + (inTwo ? ' snmp-two' : '')}>
        {sockets.map(port => (
          <button
            key={port.index}
            type="button"
            class={'snmp-socket' + (p.tab === 'Interfaces' && port.index === p.port?.index ? ' on' : '')}
            title={`${port.name}${port.alias ? `, ${port.alias}` : ''}: ${lampSaid(port.lamp).toLowerCase()}`}
            aria-label={`${port.name}: ${lampSaid(port.lamp).toLowerCase()}`}
            onClick={() => {
              if (p.tab !== 'Interfaces') {
                p.chooseTab('Interfaces');
              }
              p.pickPort(port.index);
            }}
          >
            <Lamp port={port} />
            <span class="snmp-socket-number">{port.index}</span>
          </button>
        ))}
      </div>
      <p class="snmp-lamps">
        {lampsOf(p.ports).map(one => (
          <span key={one.lamp} class="snmp-key">
            <Lamp port={one} /> {one.label} <b>{one.count}</b>
          </span>
        ))}
      </p>
    </div>
  );
};
const waiting = 'A line is drawn from the second answer on.';
const TileView = ({ p, tile }: { p: SnmpPage; tile: Tile }): VNode => (
  <article
    class="snmp-tile"
    aria-label={tile.name}
    onContextMenu={event => {
      p.watchMenu(event, tile.watch);
    }}
  >
    <header>
      <span class="snmp-tile-name" title={tile.name}>
        {tile.name}
      </span>
      <button
        type="button"
        class="ib"
        title="More"
        aria-label={`More of ${tile.name}`}
        onClick={event => {
          p.watchMenu(event, tile.watch);
        }}
      >
        {ico('more')}
      </button>
    </header>
    <p class="snmp-tile-value">{tile.said}</p>
    {tile.points ? (
      <Chart
        series={[{ name: tile.name, tone: 'first', points: tile.points }]}
        label={`${tile.name} over time`}
        said={tile.pointSaid}
        waits={p.live.reaches ? waiting : 'It is drawn where the device can be asked.'}
      />
    ) : null}
    {tile.full === undefined ? null : (
      <div class="snmp-bar-with">
        <div class="snmp-bar" role="img" aria-label={`${Math.round(tile.full * 100)} % of its range`}>
          <i style={{ width: `${tile.full * 100}%` }}></i>
        </div>
        <span>{tile.ends?.[0]}</span>
        <span>{tile.ends?.[1]}</span>
      </div>
    )}
  </article>
);

export const Overview = ({ p, device }: { p: SnmpPage; device: Device }): VNode => (
  <div class="snmp-page">
    {device.host ? null : (
      <p class="snmp-note">
        {ico('info')} Give this device its address under Connection, and it is asked for what it is.
      </p>
    )}
    {device.description ? <p class="snmp-about">{device.description}</p> : null}
    <section class="snmp-card" aria-label="The device">
      <h3>The device</h3>
      <div class="snmp-facts">
        {FACTS.map(one => (
          <div key={one.oid} class="snmp-fact">
            <span class="snmp-label">{one.label}</span>
            <span class="snmp-value">{p.saidOf(one.oid, p.values.get(one.oid)) || '–'}</span>
          </div>
        ))}
        {NAMES.map(one => (
          <div key={one.oid} class="snmp-fact">
            <span class="snmp-label">{one.label}</span>
            <Want p={p} oid={one.oid} label={one.label} />
          </div>
        ))}
      </div>
    </section>
    {p.ports.length ? (
      <section class="snmp-card" aria-label="Its interfaces">
        <h3>Its interfaces</h3>
        <Front p={p} />
      </section>
    ) : null}
    <section class="snmp-card" aria-label="What is watched">
      <h3>What is watched</h3>
      {p.watches.length ? (
        <div class="snmp-tiles">
          {p.watches.map(watch => (
            <TileView key={watch.id} p={p} tile={tileOf(p, watch)} />
          ))}
        </div>
      ) : (
        <p class="snmp-none">
          Pick an object under Browse and choose Watch: its value shows here, or how it goes over time.
        </p>
      )}
    </section>
  </div>
);

const PortRow = ({ p, port }: { p: SnmpPage; port: Port }): VNode => {
  const traffic = trafficIn(p, port);
  const isOn = port.index === p.port?.index;
  return (
    <tr
      class={isOn ? 'on' : ''}
      onClick={() => {
        p.pickPort(port.index);
      }}
    >
      <td>
        <button type="button" class="snmp-port-name" aria-expanded={isOn}>
          <Lamp port={port} /> {port.name}
        </button>
      </td>
      <td>{port.alias ?? ''}</td>
      <td>{lampSaid(port.lamp)}</td>
      <td>{port.type ? p.saidOf(`${PORT.type}.${port.index}`, p.values.get(`${PORT.type}.${port.index}`)) : ''}</td>
      <td class="snmp-figure">{port.speed ? bits(port.speed) : '–'}</td>
      <td class="snmp-figure">{lastSaid(traffic.into)}</td>
      <td class="snmp-figure">{lastSaid(traffic.out)}</td>
      <td class="snmp-figure">{port.errors}</td>
    </tr>
  );
};
const PortPane = ({ p, port }: { p: SnmpPage; port: Port }): VNode => {
  const traffic = trafficIn(p, port);
  return (
    <section class="snmp-card" aria-label={port.name}>
      <h3>{port.name}</h3>
      <div class="snmp-port">
        <div class="snmp-facts">
          <div class="snmp-fact">
            <span class="snmp-label">What it is for</span>
            <Want p={p} oid={`${PORT.alias}.${port.index}`} label="What it is for" />
          </div>
          <div class="snmp-fact">
            <span class="snmp-label">Should be</span>
            <Want p={p} oid={`${PORT.admin}.${port.index}`} label="Whether it should be up" />
          </div>
          {[
            ['Description', port.descr],
            ['Address', port.mac ?? '–'],
            ['Largest packet', port.mtu ? `${port.mtu} bytes` : '–'],
            ['Number', port.index],
          ].map(([label, value]) => (
            <div key={label} class="snmp-fact">
              <span class="snmp-label">{label}</span>
              <span class="snmp-value">{value}</span>
            </div>
          ))}
        </div>
        <Chart
          series={[
            { name: 'Received', tone: 'first', points: traffic.into },
            { name: 'Sent', tone: 'second', points: traffic.out },
          ]}
          label={`What ${port.name} receives and sends`}
          said={bits}
          waits={p.live.reaches ? waiting : 'It is drawn where the device can be asked.'}
        />
      </div>
    </section>
  );
};
export const Interfaces = ({ p }: { p: SnmpPage }): VNode =>
  p.ports.length ? (
    <div class="snmp-page">
      <section class="snmp-card" aria-label="The front">
        <Front p={p} />
      </section>
      {p.port ? <PortPane key={p.port.index} p={p} port={p.port} /> : null}
      <div class="snmp-table-room">
        <table class="snmp-table">
          <thead>
            <tr>
              <th>Interface</th>
              <th>What it is for</th>
              <th>State</th>
              <th>Type</th>
              <th class="snmp-figure">Speed</th>
              <th class="snmp-figure">Received</th>
              <th class="snmp-figure">Sent</th>
              <th class="snmp-figure">Errors</th>
            </tr>
          </thead>
          <tbody>
            {p.ports.map(port => (
              <PortRow key={port.index} p={p} port={port} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ) : (
    <p class="hint">{p.live.asking ? 'The interfaces are being read.' : 'No interfaces are known of this device.'}</p>
  );
