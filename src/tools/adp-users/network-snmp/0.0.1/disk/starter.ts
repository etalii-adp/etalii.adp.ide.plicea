/* What a new SNMP Devices starts with: the public example service of LeXtudio, which is there to try SNMP with, so that
   something answers at once. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { SnmpDocument } from '../document';

export const newExampleFile = (): SnmpDocument => {
  const device = newShortGuid();
  return {
    snmp: 1,
    devices: [
      {
        id: device,
        name: 'Example service',
        description:
          'A public service to try SNMP with, by LeXtudio. Everybody reads and changes it, so what it says varies.',
        host: 'demo.pysnmp.com',
        community: 'public',
        writeCommunity: 'private',
      },
    ],
    watches: [
      { id: newShortGuid(), device, oid: '1.3.6.1.2.1.1.3.0', name: 'Up for' },
      {
        id: newShortGuid(),
        device,
        oid: '1.3.6.1.2.1.2.2.1.10.2',
        name: 'Received by eth0',
        as: 'rate',
        unit: 'octets/s',
      },
    ],
  };
};
/* What a new one starts with where the agent adds it, to fill it itself. */
export const newEmptyFile = (): SnmpDocument => ({ snmp: 1, devices: [] });
